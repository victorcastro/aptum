"""A profile as the backup file stores it. A new CV column or table must be added here:
tests/test_backup.py fails when one is missing."""

from pydantic import BaseModel

from aptum_api.modules.backup.schemas import (
    BackupCertification,
    BackupCompany,
    BackupEducation,
    BackupExperience,
    BackupLanguage,
    BackupProfile,
    BackupProfileFields,
    BackupProject,
    BackupSkillGroup,
)
from aptum_api.modules.companies.models import Company
from aptum_api.modules.profile.models import Experience, Profile, ProfileSkill
from aptum_api.modules.skill_categories.models import SkillCategory


def _build[T: BaseModel](schema: type[T], row, **fields) -> T:
    copied = {name: getattr(row, name) for name in schema.model_fields if name not in fields}
    return schema(**copied, **fields)


def _by_id(rows) -> list:
    return sorted(rows, key=lambda row: row.id)


def _company(company: Company) -> BackupCompany:
    return _build(BackupCompany, company, industry=company.industry.name if company.industry else None)


def _experience(row: Experience) -> BackupExperience:
    return _build(
        BackupExperience,
        row,
        employer=_company(row.employer),
        client=_company(row.client) if row.client else None,
        functions=[function.description for function in _by_id(row.functions)],
        skills=[skill.name for skill in row.skills],
    )


def _skill_names(rows: list[ProfileSkill], category_id: int | None) -> list[str]:
    group = [row for row in rows if row.category_id == category_id]
    return [row.skill.name for row in sorted(group, key=lambda row: (row.position or 0, row.id))]


def serialize_profile(profile: Profile, categories: list[SkillCategory]) -> BackupProfile:
    """`categories` are the skill groups of the profile, in print order."""
    return BackupProfile(
        **{name: getattr(profile, name) for name in BackupProfileFields.model_fields},
        name=profile.name,
        is_default=profile.is_default,
        experiences=[_experience(row) for row in _by_id(profile.experiences)],
        educations=[_build(BackupEducation, row, degree=row.degree.name) for row in _by_id(profile.educations)],
        skill_groups=[
            BackupSkillGroup(name=category.name, skills=_skill_names(profile.skills, category.id))
            for category in categories
        ],
        other_skills=_skill_names(profile.skills, None),
        languages=[_build(BackupLanguage, row) for row in _by_id(profile.languages)],
        certifications=[_build(BackupCertification, row) for row in _by_id(profile.certifications)],
        projects=[_build(BackupProject, row) for row in _by_id(profile.projects)],
    )
