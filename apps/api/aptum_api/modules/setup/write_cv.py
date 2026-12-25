"""Writes a CV given as plain data on an empty profile. Used by the installer's sample CV and by the
developer seeder; restoring a backup uses its catalog helpers. Never commits.

Companies are `(name, industry)` pairs, with the industry spelled as in the catalog; degrees,
languages and levels must exist in their catalogs. Companies and skills are created when missing.
Skills are grouped by CV category, in print order; the None group is `Other`.
"""

from sqlalchemy.orm import Session

from aptum_api.common.utils import normalize_name, slugify
from aptum_api.modules.commons.models import Degree
from aptum_api.modules.companies.models import Company, Industry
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
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.skills.models import Skill


def get_or_create_company(
    db: Session,
    name: str,
    industry: str | None,
    *,
    consultancy: bool = False,
    created_by: int | None = None,
    **details: str | None,
) -> Company:
    """`details` are other columns of a new company; an existing one never changes."""
    normalized = normalize_name(name)
    company = db.query(Company).filter(Company.normalized_name == normalized).first()
    if company is None:
        industry_row = db.query(Industry).filter(Industry.name == industry).first() if industry else None
        company = Company(
            name=name,
            normalized_name=normalized,
            industry_id=industry_row.id if industry_row else None,
            is_consultancy=consultancy,
            created_by_user_id=created_by,
            **details,
        )
        db.add(company)
        db.flush()
    return company


def get_or_create_skill(db: Session, name: str, created_by: int | None = None) -> Skill:
    slug = slugify(name)
    skill = db.query(Skill).filter(Skill.slug == slug).first()
    if skill is None:
        skill = Skill(name=name, slug=slug, created_by_user_id=created_by)
        db.add(skill)
        db.flush()
    return skill


def get_degree(db: Session, name: str) -> Degree:
    return db.query(Degree).filter(Degree.name == name).one()


def _category(db: Session, profile: Profile, name: str, position: int) -> SkillCategory:
    """The seeder's --reset keeps the profile's categories, so they are looked up first."""
    category = (
        db.query(SkillCategory)
        .filter(SkillCategory.profile_id == profile.id, SkillCategory.name == name)
        .first()
    )
    if category is None:
        category = SkillCategory(profile_id=profile.id, name=name, position=position)
        db.add(category)
        db.flush()
    return category


def write_cv(db: Session, profile: Profile, cv: dict, *, created_by: int | None = None) -> None:
    """`created_by` becomes the creator of the catalog rows added here, who may then edit them."""
    for field, value in cv["fields"].items():
        setattr(profile, field, value)
    for data in cv["experiences"]:
        row = dict(data)
        employer, client = row.pop("employer"), row.pop("client", None)
        functions, skills = row.pop("functions"), row.pop("skills")
        profile.experiences.append(
            Experience(
                employer_id=get_or_create_company(db, *employer, created_by=created_by).id,
                client_id=get_or_create_company(db, *client, created_by=created_by).id if client else None,
                is_current=row.get("end_date") is None,
                functions=[ExperienceFunction(description=text) for text in functions],
                skills=[get_or_create_skill(db, name, created_by) for name in skills],
                **row,
            )
        )
    for data in cv["educations"]:
        profile.educations.append(Education(**{**data, "degree": get_degree(db, data["degree"])}))
    for order, (name, skills) in enumerate(cv["skills"].items(), start=1):
        category_id = _category(db, profile, name, order).id if name else None
        for position, skill in enumerate(skills, start=1):
            profile.skills.append(
                ProfileSkill(skill_id=get_or_create_skill(db, skill, created_by).id, category_id=category_id, position=position)
            )
    profile.languages = [ProfileLanguage(**data) for data in cv["languages"]]
    profile.certifications = [Certification(**data) for data in cv["certifications"]]
    profile.projects = [Project(**data) for data in cv["projects"]]
