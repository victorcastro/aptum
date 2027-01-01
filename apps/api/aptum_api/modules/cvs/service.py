from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.orm import Session

from aptum_api.core.exceptions import AptumError, ConflictError, NotFoundError
from aptum_api.db.base import Base
from aptum_api.modules.commons.repository import CommonsRepository
from aptum_api.modules.companies.repository import CompanyRepository
from aptum_api.modules.cvs.models import (
    CV,
    Certification,
    CVLanguage,
    CVSkill,
    Education,
    Experience,
    Project,
)
from aptum_api.modules.cvs.repository import CVRepository
from aptum_api.modules.cvs.schemas import (
    CVSkillGroup,
    CVSkillItem,
    CVSkillOrder,
    CVSkillsGrouped,
    CVUpdate,
    ExperienceCreate,
    ExperienceUpdate,
    ProjectOrder,
)
from aptum_api.modules.skill_categories import policy
from aptum_api.modules.skill_categories.models import print_order
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository
from aptum_api.modules.skill_categories.schemas import SkillCategoryRef
from aptum_api.modules.skills.repository import SkillRepository

_LABELS = {
    Experience: "Experience",
    Education: "Education",
    Certification: "Certification",
    Project: "Project",
    CVLanguage: "Language",
    CVSkill: "Skill",
}

_ORDER = {
    Education: (Education.end_year.desc().nulls_first(), Education.id),
    Certification: (Certification.issue_date.desc().nulls_last(), Certification.id),
    Project: (Project.position, Project.id),
    CVLanguage: (CVLanguage.level_rank.desc(), CVLanguage.language_code),
    CVSkill: (CVSkill.position, CVSkill.id),
}

_DATE_RANGES = {
    Project: ("start_date", "end_date"),
    Certification: ("issue_date", "expiration_date"),
}


def _next_skill_position(skills, category_id: int | None) -> int:
    """The slot after the last skill of the category."""
    return max((skill.position for skill in skills if skill.category_id == category_id), default=0) + 1


def group_skills(rows: list[CVSkill]) -> CVSkillsGrouped:
    """Groups by CV category in category `position` order, `Other` (no category) last; empty
    groups are left out and each group follows the user's skill `position`, then `id`."""
    by_category: dict[int | None, list[CVSkillItem]] = {}
    categories = {}
    for row in sorted(rows, key=lambda row: (row.position or 0, row.id)):
        key = row.category.id if row.category else None
        if row.category:
            categories[key] = row.category
        by_category.setdefault(key, []).append(
            CVSkillItem(
                id=row.id,
                skill_id=row.skill_id,
                name=row.skill.name,
            )
        )
    groups = [
        CVSkillGroup(
            category=SkillCategoryRef(id=category.id, name=category.name),
            skills=by_category[category.id],
        )
        for category in sorted(categories.values(), key=print_order)
    ]
    if None in by_category:
        groups.append(
            CVSkillGroup(
                category=None,
                skills=by_category[None],
            )
        )
    return CVSkillsGrouped(total=len(rows), groups=groups)


class CVService:
    """Every operation takes the authenticated user's id and resolves their CV first,
    so a client can never reach another user's CV rows. `cv_id` is the CV the client
    chose (None: the user's default); one that is not the user's is 404."""

    def __init__(self, db: Session, cv_id: UUID | None = None) -> None:
        self.db = db
        self.cv_id = cv_id
        self.repository = CVRepository(db)
        self.companies = CompanyRepository(db)
        self.commons = CommonsRepository(db)
        self.skills = SkillRepository(db)
        self.categories = SkillCategoryRepository(db)

    def get_or_create(self, user_id: int) -> CV:
        cv = self.repository.find_selected(user_id, self.cv_id)
        return cv if cv is not None else self._save(self.repository.create(user_id))

    def set_preferred_template(self, cv: CV, template_id: str | None) -> CV:
        return self._save(self.repository.update(cv, preferred_template=template_id))

    def _save(self, row):
        self.db.commit()
        self.db.refresh(row)
        return row

    def update(self, user_id: int, data: CVUpdate) -> CV:
        cv = self._get_owned(user_id)
        return self._save(self.repository.update(cv, **data.model_dump(exclude_unset=True)))

    def list_experiences(self, user_id: int):
        cv = self._get_owned(user_id)
        return sorted(cv.experiences, key=lambda exp: (exp.start_date, exp.id), reverse=True)

    def add_experience(self, user_id: int, data: ExperienceCreate):
        cv = self._get_owned(user_id)
        self._check_companies(data.employer_id, data.client_id)
        fields = data.model_dump()
        skills = self._resolve_skills(fields.pop("skill_ids"))
        return self._save(
            self.repository.add_experience(
                cv,
                skills=skills,
                is_current=data.end_date is None,
                **fields,
            )
        )

    def update_experience(self, user_id: int, experience_id: int, data: ExperienceUpdate):
        experience = self._get_owned_row(user_id, Experience, experience_id)
        fields = data.model_dump(exclude_unset=True)
        functions = fields.pop("functions", None)
        skill_ids = fields.pop("skill_ids", None)
        skills = None if skill_ids is None else self._resolve_skills(skill_ids)
        self._check_range(experience, fields, "start_date", "end_date")
        employer_id = fields.get("employer_id", experience.employer_id)
        client_id = fields.get("client_id", experience.client_id)
        if client_id is not None and client_id == employer_id:
            raise AptumError("client_id must differ from employer_id")
        self._check_companies(fields.get("employer_id"), fields.get("client_id"))
        if "end_date" in fields:
            fields["is_current"] = fields["end_date"] is None
        return self._save(self.repository.update_experience(experience, functions, skills, **fields))

    def delete_experience(self, user_id: int, experience_id: int) -> None:
        self.delete_row(user_id, Experience, experience_id)

    def list_rows(self, user_id: int, model: type[Base]):
        cv = self._get_owned(user_id)
        return self.repository.list_rows(model, cv, *_ORDER[model])

    def list_skills_grouped(self, user_id: int) -> CVSkillsGrouped:
        return group_skills(self.list_rows(user_id, CVSkill))

    def reorder_skills(self, user_id: int, data: CVSkillOrder) -> CVSkillsGrouped:
        cv = self._get_owned(user_id)
        category_id = self._resolve_category_id(cv.id, data.category_id)
        rows = [skill for skill in cv.skills if skill.category_id == category_id]
        policy.check_skill_order(data.ids, [skill.id for skill in rows])
        by_id = {skill.id: skill for skill in rows}
        for position, skill_id in enumerate(data.ids, start=1):
            by_id[skill_id].position = position
        self.db.commit()
        return self.list_skills_grouped(user_id)

    def reorder_projects(self, user_id: int, data: ProjectOrder) -> list[Project]:
        cv = self._get_owned(user_id)
        by_id = {project.id: project for project in cv.projects}
        if sorted(data.ids) != sorted(by_id):
            raise AptumError("ids must list every project exactly once")
        for position, project_id in enumerate(data.ids, start=1):
            by_id[project_id].position = position
        self.db.commit()
        return self.list_rows(user_id, Project)

    def add_row(self, user_id: int, model: type[Base], data: BaseModel):
        cv = self._get_owned(user_id)
        fields = data.model_dump()
        if model is CVLanguage and any(
            language.language_code == fields["language_code"] for language in cv.languages
        ):
            raise ConflictError("Language already added")
        if model is CVLanguage:
            self._check_language_catalog(fields)
        if model is Education:
            self._check_degree_catalog(fields)
        if model is Project:
            fields["position"] = max((project.position for project in cv.projects), default=0) + 1
        if model is CVSkill:
            catalog_skill = self.skills.get(fields["skill_id"])
            if catalog_skill is None:
                raise NotFoundError("Skill not found")
            if any(skill.skill_id == fields["skill_id"] for skill in cv.skills):
                raise ConflictError("Skill already added")
            fields["category_id"] = self._resolve_category_id(cv.id, fields.get("category_id"))
            fields["position"] = _next_skill_position(cv.skills, fields["category_id"])
        return self._save(self.repository.add_row(model, cv, **fields))

    def update_row(self, user_id: int, model: type[Base], row_id: int, data: BaseModel):
        row = self._get_owned_row(user_id, model, row_id)
        fields = data.model_dump(exclude_unset=True)
        if model in _DATE_RANGES:
            self._check_range(row, fields, *_DATE_RANGES[model])
        if model is Education:
            self._check_range(row, fields, "start_year", "end_year")
        if model is CVLanguage:
            self._check_language_catalog(fields)
        if model is Education:
            self._check_degree_catalog(fields)
        if model is CVSkill and "category_id" in fields:
            fields["category_id"] = self._resolve_category_id(row.cv_id, fields["category_id"])
            if fields["category_id"] != row.category_id:
                siblings = [skill for skill in self._get_owned(user_id).skills if skill is not row]
                fields["position"] = _next_skill_position(siblings, fields["category_id"])
        return self._save(self.repository.update_row(row, **fields))

    def delete_row(self, user_id: int, model: type[Base], row_id: int) -> None:
        row = self._get_owned_row(user_id, model, row_id)
        self.repository.delete_row(row)
        self.db.commit()

    def _resolve_category_id(self, cv_id: UUID, category_id: int | None) -> int | None:
        """The chosen category's id, or None (`Other`). 404 when it is not one of the CV's."""
        if category_id is not None and self.categories.get_owned(cv_id, category_id) is None:
            raise NotFoundError("Skill category not found")
        return category_id

    def _check_language_catalog(self, fields: dict) -> None:
        code = fields.get("language_code")
        if code is not None and not self.commons.has_language(code):
            raise NotFoundError("Language not found")
        level = fields.get("proficiency")
        if level is not None and not self.commons.has_language_level(level):
            raise NotFoundError("Language level not found")

    def _check_degree_catalog(self, fields: dict) -> None:
        degree_id = fields.get("degree_id")
        if degree_id is not None and not self.commons.has_degree(degree_id):
            raise NotFoundError("Degree not found")

    def _resolve_skills(self, skill_ids: list[int]) -> list:
        skills = []
        for skill_id in dict.fromkeys(skill_ids):
            skill = self.skills.get(skill_id)
            if skill is None:
                raise NotFoundError("Skill not found")
            skills.append(skill)
        return skills

    def _check_companies(self, *company_ids: int | None) -> None:
        for company_id in set(company_ids) - {None}:
            if self.companies.get(company_id) is None:
                raise NotFoundError("Company not found")

    @staticmethod
    def _check_range(row, fields: dict, start_field: str, end_field: str) -> None:
        start = fields.get(start_field, getattr(row, start_field))
        end = fields.get(end_field, getattr(row, end_field))
        if start is not None and end is not None and end < start:
            raise AptumError(f"{end_field} must not be before {start_field}")

    def _get_owned_row(self, user_id: int, model: type[Base], row_id: int):
        cv = self._get_owned(user_id)
        row = self.repository.get_row(model, cv, row_id)
        if row is None:
            raise NotFoundError(f"{_LABELS[model]} not found")
        return row

    def _get_owned(self, user_id: int) -> CV:
        cv = self.repository.find_selected(user_id, self.cv_id)
        if cv is None:
            raise NotFoundError("CV not found")
        return cv
