from datetime import UTC, datetime
from importlib.metadata import version
from uuid import UUID, uuid4

from sqlalchemy.exc import DataError, IntegrityError
from sqlalchemy.orm import Session

from aptum_api.common.utils import normalize_name, slugify
from aptum_api.core.exceptions import AptumError, ConflictError, NotFoundError
from aptum_api.core.permissions import Actor, Permission, has_permission
from aptum_api.modules.backup import policy
from aptum_api.modules.backup.schemas import (
    BACKUP_FORMAT,
    FORMAT_VERSION,
    BackupCompany,
    BackupExperience,
    BackupFile,
    BackupPreview,
    BackupProfile,
    BackupProfileFields,
    BackupProfilePreview,
    BackupRestoreRequest,
    RestoreChoice,
    SkillMatch,
)
from aptum_api.modules.backup.serialize import serialize_profile
from aptum_api.modules.commons.repository import CommonsRepository
from aptum_api.modules.companies.models import Company
from aptum_api.modules.profile.models import (
    Certification,
    Education,
    Experience,
    ExperienceFunction,
    Profile,
    ProfileLanguage,
    ProfileSkill,
    Project,
)
from aptum_api.modules.profile.repository import ProfileRepository
from aptum_api.modules.profile.service import ProfileService
from aptum_api.modules.setup.write_cv import get_or_create_company, get_or_create_skill
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository
from aptum_api.modules.skills.models import Skill
from aptum_api.modules.skills.repository import SkillRepository
from aptum_api.modules.users.repository import UserRepository

_CV_RELATIONS = ("experiences", "educations", "languages", "skills", "certifications", "projects")


class BackupService:
    """Backup of one user: their profiles with their CVs. Never their password, role or sessions."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.repository = ProfileRepository(db)
        self.categories = SkillCategoryRepository(db)
        self.commons = CommonsRepository(db)
        self.skills = SkillRepository(db)
        self.users = UserRepository(db)

    def export(self, user_id: int, profile_ids: list[UUID]) -> BackupFile:
        profiles = self.repository.list_by_user(user_id)
        if set(profile_ids) - {profile.id for profile in profiles}:
            raise NotFoundError("CV not found")
        return BackupFile(
            format=BACKUP_FORMAT,
            format_version=FORMAT_VERSION,
            exported_at=datetime.now(UTC),
            api_version=version("aptum-api"),
            profiles=[
                serialize_profile(profile, self.categories.list_for(profile.id))
                for profile in profiles
                if profile.id in profile_ids
            ],
        )

    def preview(self, user: Actor, backup: BackupFile) -> BackupPreview:
        """What restoring the file would do. Writes nothing."""
        self._check_languages(backup.profiles)
        profiles = self.repository.list_by_user(user.id)
        degrees = self._degrees()
        suggestions = policy.suggest(
            backup.profiles,
            profiles,
            empty=next((profile for profile in profiles if profile.is_default and self._is_empty(profile)), None),
            can_add=has_permission(user, Permission.profile_manage_multiple),
        )
        by_name = {normalize_name(profile.name): profile.id for profile in profiles}
        return BackupPreview(
            profiles=[
                BackupProfilePreview(
                    index=index,
                    name=data.name,
                    headline=data.headline,
                    experiences=len(data.experiences),
                    educations=len(data.educations),
                    skills=len(data.other_skills) + sum(len(group.skills) for group in data.skill_groups),
                    languages=len(data.languages),
                    certifications=len(data.certifications),
                    projects=len(data.projects),
                    same_name_profile_id=by_name.get(normalize_name(data.name)),
                    suggested_action=suggestion.action,
                    suggested_name=suggestion.name,
                    suggested_profile_id=suggestion.profile_id,
                    missing_degrees=_missing_degrees(data, degrees),
                    skill_matches=self._skill_matches(data),
                )
                for index, (data, suggestion) in enumerate(zip(backup.profiles, suggestions, strict=True))
            ]
        )

    def restore(self, user: Actor, data: BackupRestoreRequest) -> list[Profile]:
        """All the chosen profiles or none, in one transaction. Returns the profiles of the account."""
        ProfileService(self.db).get_or_create(user.id)
        self.users.get_for_update(user.id)
        profiles = self.repository.list_by_user(user.id)
        policy.check_choices(user, data.profiles, len(data.backup.profiles), profiles)
        chosen = [data.backup.profiles[choice.index] for choice in data.profiles]
        self._check_languages(chosen)
        degrees = self._resolve_degrees(chosen, data.degrees)
        try:
            targets = self._targets(user.id, data.profiles, {profile.id: profile for profile in profiles})
            for target, profile in zip(targets, chosen, strict=True):
                self._write(target, profile, degrees, user.id)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise ConflictError("The backup could not be restored because the data changed; try again") from exc
        except DataError as exc:
            self.db.rollback()
            raise AptumError("The backup has values that cannot be saved") from exc
        return self.repository.list_by_user(user.id)

    def _targets(self, user_id: int, choices: list[RestoreChoice], profiles: dict[UUID, Profile]) -> list[Profile]:
        """The profile each choice writes on, with an empty CV and its final name. Replaced profiles keep
        their id and stay the default. They get a temporary name first, so they can swap names."""
        targets = []
        for choice in choices:
            if choice.replace_profile_id is None:
                target = self.repository.add(Profile(user_id=user_id, name=uuid4().hex, is_default=False))
            else:
                target = profiles[choice.replace_profile_id]
                target.name = uuid4().hex
                self._clear(target)
            targets.append(target)
        self.db.flush()
        for target, choice in zip(targets, choices, strict=True):
            target.name = choice.name
        self.db.flush()
        return targets

    def _clear(self, profile: Profile) -> None:
        for relation in _CV_RELATIONS:
            setattr(profile, relation, [])
        profile.embedding = None
        self.db.flush()
        for category in self.categories.list_for(profile.id):
            self.categories.delete(category)

    def _write(self, target: Profile, data: BackupProfile, degrees: dict[str, int], user_id: int) -> None:
        fields = data.model_dump()
        for name in BackupProfileFields.model_fields:
            setattr(target, name, fields[name])
        target.experiences = [self._experience(row, user_id) for row in data.experiences]
        target.educations = [
            Education(**row.model_dump(exclude={"degree"}), degree_id=degrees[row.degree]) for row in data.educations
        ]
        target.languages = [ProfileLanguage(**row.model_dump()) for row in data.languages]
        target.certifications = [Certification(**row.model_dump()) for row in data.certifications]
        target.projects = [Project(**row.model_dump()) for row in data.projects]
        target.skills = self._profile_skills(target, data, user_id)

    def _profile_skills(self, target: Profile, data: BackupProfile, user_id: int) -> list[ProfileSkill]:
        groups: list[tuple[int | None, list[str]]] = []
        for position, group in enumerate(data.skill_groups, start=1):
            groups.append((self.categories.create(target.id, group.name, position).id, group.skills))
        groups.append((None, data.other_skills))
        rows, used = [], set()
        for category_id, names in groups:
            for position, skill in enumerate(self._skill_rows(names, user_id), start=1):
                if skill.id not in used:
                    used.add(skill.id)
                    rows.append(ProfileSkill(skill_id=skill.id, category_id=category_id, position=position))
        return rows

    def _experience(self, data: BackupExperience, user_id: int) -> Experience:
        employer = self._company(data.employer, user_id)
        client = self._company(data.client, user_id) if data.client else None
        return Experience(
            **data.model_dump(exclude={"employer", "client", "functions", "skills"}),
            employer_id=employer.id,
            client_id=client.id if client and client.id != employer.id else None,
            is_current=data.end_date is None,
            functions=[ExperienceFunction(description=text) for text in data.functions],
            skills=self._skill_rows(data.skills, user_id),
        )

    def _company(self, data: BackupCompany, user_id: int) -> Company:
        return get_or_create_company(
            self.db,
            data.name,
            data.industry,
            consultancy=data.is_consultancy,
            created_by=user_id,
            city=data.city,
            country_code=data.country_code,
            website=data.website,
        )

    def _skill_rows(self, names: list[str], user_id: int) -> list[Skill]:
        """Without repeats: two names may be the same skill in this catalog."""
        rows = [get_or_create_skill(self.db, name, user_id) for name in names]
        return list({row.id: row for row in rows}.values())

    def _is_empty(self, profile: Profile) -> bool:
        fields = (getattr(profile, name) for name in BackupProfileFields.model_fields)
        rows = (getattr(profile, relation) for relation in _CV_RELATIONS)
        return not any(fields) and not any(rows) and not self.categories.list_for(profile.id)

    def _check_languages(self, profiles: list[BackupProfile]) -> None:
        for language in (language for profile in profiles for language in profile.languages):
            if not self.commons.has_language(language.language_code):
                raise AptumError(f"This installation does not have the language '{language.language_code}'")
            if not self.commons.has_language_level(language.proficiency):
                raise AptumError(f"This installation does not have the language level '{language.proficiency}'")

    def _degrees(self) -> dict[str, int]:
        return {normalize_name(degree.name): degree.id for degree in self.commons.list_degrees()}

    def _resolve_degrees(self, profiles: list[BackupProfile], chosen: dict[str, int]) -> dict[str, int]:
        """Catalog id of every degree name in the file. `chosen` only counts for the missing ones."""
        catalog = self._degrees()
        resolved = {}
        for name in {education.degree for profile in profiles for education in profile.educations}:
            degree_id = catalog.get(normalize_name(name), chosen.get(name))
            if degree_id is None:
                raise AptumError(f"Choose an equivalent for the degree '{name}'")
            if degree_id not in catalog.values():
                raise NotFoundError("Degree not found")
            resolved[name] = degree_id
        return resolved

    def _skill_matches(self, data: BackupProfile) -> list[SkillMatch]:
        names = [
            *(name for group in data.skill_groups for name in group.skills),
            *data.other_skills,
            *(name for experience in data.experiences for name in experience.skills),
        ]
        first: dict[str, str] = {}
        matches = []
        for name in dict.fromkeys(names):
            slug = slugify(name)
            if slug not in first:
                existing = self.skills.get_by_slug(slug)
                first[slug] = existing.name if existing else name
            if normalize_name(first[slug]) != normalize_name(name):
                matches.append(SkillMatch(name=name, becomes=first[slug]))
        return matches


def _missing_degrees(data: BackupProfile, catalog: dict[str, int]) -> list[str]:
    names = dict.fromkeys(education.degree for education in data.educations)
    return [name for name in names if normalize_name(name) not in catalog]
