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
    BackupCV,
    BackupCVFields,
    BackupCVPreview,
    BackupExperience,
    BackupFile,
    BackupPreview,
    BackupRestoreRequest,
    RestoreChoice,
    SkillMatch,
)
from aptum_api.modules.backup.serialize import serialize_cv
from aptum_api.modules.commons.repository import CommonsRepository
from aptum_api.modules.companies.models import Company
from aptum_api.modules.cvs.models import (
    CV,
    Certification,
    CVLanguage,
    CVSkill,
    Education,
    Experience,
    ExperienceFunction,
    Project,
)
from aptum_api.modules.cvs.repository import CVRepository
from aptum_api.modules.cvs.service import CVService
from aptum_api.modules.cvs.write_cv import get_or_create_company, get_or_create_skill
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository
from aptum_api.modules.skills.models import Skill
from aptum_api.modules.skills.repository import SkillRepository
from aptum_api.modules.users.repository import UserRepository

_FIELDS_OF_AN_EMPTY_CV = frozenset({"target_role"})
_CV_RELATIONS = ("experiences", "educations", "languages", "skills", "certifications", "projects")


class BackupService:
    """Backup of one user: their CVs. Never their password, role or sessions."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.repository = CVRepository(db)
        self.categories = SkillCategoryRepository(db)
        self.commons = CommonsRepository(db)
        self.skills = SkillRepository(db)
        self.users = UserRepository(db)

    def export(self, user_id: int, cv_ids: list[UUID]) -> BackupFile:
        cvs = self.repository.list_by_user(user_id)
        if set(cv_ids) - {cv.id for cv in cvs}:
            raise NotFoundError("CV not found")
        return BackupFile(
            format=BACKUP_FORMAT,
            format_version=FORMAT_VERSION,
            exported_at=datetime.now(UTC),
            api_version=version("aptum-api"),
            profiles=[
                serialize_cv(cv, self.categories.list_for(cv.id))
                for cv in cvs
                if cv.id in cv_ids
            ],
        )

    def preview(self, user: Actor, backup: BackupFile) -> BackupPreview:
        """What restoring the file would do. Writes nothing."""
        self._check_languages(backup.profiles)
        cvs = self.repository.list_by_user(user.id)
        degrees = self._degrees()
        suggestions = policy.suggest(
            backup.profiles,
            cvs,
            empty=next((cv for cv in cvs if cv.is_default and self._is_empty(cv)), None),
            can_add=has_permission(user, Permission.cv_manage_multiple),
        )
        by_name = {normalize_name(cv.name): cv.id for cv in cvs}
        return BackupPreview(
            cvs=[
                BackupCVPreview(
                    index=index,
                    name=data.name,
                    headline=data.headline,
                    experiences=len(data.experiences),
                    educations=len(data.educations),
                    skills=len(data.other_skills) + sum(len(group.skills) for group in data.skill_groups),
                    languages=len(data.languages),
                    certifications=len(data.certifications),
                    projects=len(data.projects),
                    same_name_cv_id=by_name.get(normalize_name(data.name)),
                    suggested_action=suggestion.action,
                    suggested_name=suggestion.name,
                    suggested_cv_id=suggestion.cv_id,
                    missing_degrees=_missing_degrees(data, degrees),
                    skill_matches=self._skill_matches(data),
                )
                for index, (data, suggestion) in enumerate(zip(backup.profiles, suggestions, strict=True))
            ]
        )

    def restore(self, user: Actor, data: BackupRestoreRequest) -> list[CV]:
        """All the chosen CVs or none, in one transaction. Returns the CVs of the account."""
        CVService(self.db).get_or_create(user.id)
        self.users.get_for_update(user.id)
        cvs = self.repository.list_by_user(user.id)
        policy.check_choices(user, data.cvs, len(data.backup.profiles), cvs)
        chosen = [data.backup.profiles[choice.index] for choice in data.cvs]
        self._check_languages(chosen)
        degrees = self._resolve_degrees(chosen, data.degrees)
        try:
            targets = self._targets(user.id, data.cvs, {cv.id: cv for cv in cvs})
            for target, cv in zip(targets, chosen, strict=True):
                self._write(target, cv, degrees, user.id)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise ConflictError("The backup could not be restored because the data changed; try again") from exc
        except DataError as exc:
            self.db.rollback()
            raise AptumError("The backup has values that cannot be saved") from exc
        return self.repository.list_by_user(user.id)

    def _targets(self, user_id: int, choices: list[RestoreChoice], cvs: dict[UUID, CV]) -> list[CV]:
        """The CV each choice writes on, empty and with its final name. Replaced CVs keep
        their id and stay the default. They get a temporary name first, so they can swap names."""
        targets = []
        for choice in choices:
            if choice.replace_cv_id is None:
                target = self.repository.add(CV(user_id=user_id, name=uuid4().hex, is_default=False))
            else:
                target = cvs[choice.replace_cv_id]
                target.name = uuid4().hex
                self._clear(target)
            targets.append(target)
        self.db.flush()
        for target, choice in zip(targets, choices, strict=True):
            target.name = choice.name
        self.db.flush()
        return targets

    def _clear(self, cv: CV) -> None:
        for relation in _CV_RELATIONS:
            setattr(cv, relation, [])
        cv.embedding = None
        self.db.flush()
        for category in self.categories.list_for(cv.id):
            self.categories.delete(category)

    def _write(self, target: CV, data: BackupCV, degrees: dict[str, int], user_id: int) -> None:
        fields = data.model_dump()
        for name in BackupCVFields.model_fields:
            setattr(target, name, fields[name])
        target.experiences = [self._experience(row, user_id) for row in data.experiences]
        target.educations = [
            Education(**row.model_dump(exclude={"degree"}), degree_id=degrees[row.degree]) for row in data.educations
        ]
        target.languages = [CVLanguage(**row.model_dump()) for row in data.languages]
        target.certifications = [Certification(**row.model_dump()) for row in data.certifications]
        target.projects = [
            Project(**row.model_dump(), position=position) for position, row in enumerate(data.projects, start=1)
        ]
        target.skills = self._cv_skills(target, data, user_id)

    def _cv_skills(self, target: CV, data: BackupCV, user_id: int) -> list[CVSkill]:
        groups: list[tuple[int | None, list[str]]] = []
        for position, group in enumerate(data.skill_groups, start=1):
            groups.append((self.categories.create(target.id, group.name, position).id, group.skills))
        groups.append((None, data.other_skills))
        rows, used = [], set()
        for category_id, names in groups:
            for position, skill in enumerate(self._skill_rows(names, user_id), start=1):
                if skill.id not in used:
                    used.add(skill.id)
                    rows.append(CVSkill(skill_id=skill.id, category_id=category_id, position=position))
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

    def _is_empty(self, cv: CV) -> bool:
        fields = (getattr(cv, name) for name in BackupCVFields.model_fields if name not in _FIELDS_OF_AN_EMPTY_CV)
        rows = (getattr(cv, relation) for relation in _CV_RELATIONS)
        return not any(fields) and not any(rows) and not self.categories.list_for(cv.id)

    def _check_languages(self, cvs: list[BackupCV]) -> None:
        for language in (language for cv in cvs for language in cv.languages):
            if not self.commons.has_language(language.language_code):
                raise AptumError(f"This installation does not have the language '{language.language_code}'")
            if not self.commons.has_language_level(language.proficiency):
                raise AptumError(f"This installation does not have the language level '{language.proficiency}'")

    def _degrees(self) -> dict[str, int]:
        return {normalize_name(degree.name): degree.id for degree in self.commons.list_degrees()}

    def _resolve_degrees(self, cvs: list[BackupCV], chosen: dict[str, int]) -> dict[str, int]:
        """Catalog id of every degree name in the file. `chosen` only counts for the missing ones."""
        catalog = self._degrees()
        resolved = {}
        for name in {education.degree for cv in cvs for education in cv.educations}:
            degree_id = catalog.get(normalize_name(name), chosen.get(name))
            if degree_id is None:
                raise AptumError(f"Choose an equivalent for the degree '{name}'")
            if degree_id not in catalog.values():
                raise NotFoundError("Degree not found")
            resolved[name] = degree_id
        return resolved

    def _skill_matches(self, data: BackupCV) -> list[SkillMatch]:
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


def _missing_degrees(data: BackupCV, catalog: dict[str, int]) -> list[str]:
    names = dict.fromkeys(education.degree for education in data.educations)
    return [name for name in names if normalize_name(name) not in catalog]
