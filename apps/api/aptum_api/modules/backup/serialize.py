"""A CV as the backup file stores it. A new CV column or table must be added here:
tests/modules/backup/test_backup.py fails when one is missing."""

from pydantic import BaseModel

from aptum_api.modules.backup.schemas import (
    BackupCertification,
    BackupCompany,
    BackupCV,
    BackupCVFields,
    BackupEducation,
    BackupExperience,
    BackupLanguage,
    BackupProject,
    BackupSkillGroup,
)
from aptum_api.modules.companies.models import Company
from aptum_api.modules.cvs.models import CV, CVSkill, Experience
from aptum_api.modules.skill_categories.models import SkillCategory


def _build[T: BaseModel](schema: type[T], row, **fields) -> T:
    copied = {name: getattr(row, name) for name in schema.model_fields if name not in fields}
    return schema(**copied, **fields)


def _by_id(rows) -> list:
    return sorted(rows, key=lambda row: row.id)


def _by_position(rows) -> list:
    return sorted(rows, key=lambda row: (row.position or 0, row.id))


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


def _skill_names(rows: list[CVSkill], category_id: int | None) -> list[str]:
    group = [row for row in rows if row.category_id == category_id]
    return [row.skill.name for row in _by_position(group)]


def serialize_cv(cv: CV, categories: list[SkillCategory]) -> BackupCV:
    """`categories` are the skill groups of the CV, in print order."""
    return BackupCV(
        **{name: getattr(cv, name) for name in BackupCVFields.model_fields},
        name=cv.name,
        is_default=cv.is_default,
        experiences=[_experience(row) for row in _by_id(cv.experiences)],
        educations=[_build(BackupEducation, row, degree=row.degree.name) for row in _by_id(cv.educations)],
        skill_groups=[
            BackupSkillGroup(name=category.name, skills=_skill_names(cv.skills, category.id))
            for category in categories
        ],
        other_skills=_skill_names(cv.skills, None),
        languages=[_build(BackupLanguage, row) for row in _by_id(cv.languages)],
        certifications=[_build(BackupCertification, row) for row in _by_id(cv.certifications)],
        projects=[_build(BackupProject, row) for row in _by_position(cv.projects)],
    )
