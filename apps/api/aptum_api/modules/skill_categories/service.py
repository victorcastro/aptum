from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from aptum_api.common.utils import normalize_name, slugify
from aptum_api.core.exceptions import AptumError, ConflictError, NotFoundError
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.cvs.repository import CVRepository
from aptum_api.modules.skill_categories import policy
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository
from aptum_api.modules.skill_categories.schemas import (
    SkillCategoryCreate,
    SkillCategoryOrder,
    SkillCategoryUpdate,
)


class SkillCategoryService:
    """The skill categories of the caller's selected CV (`cv_id`; None is their
    default). Another CV's category is 404."""

    def __init__(self, db: Session, cv_id: UUID | None = None) -> None:
        self.db = db
        self.cv_id = cv_id
        self.repository = SkillCategoryRepository(db)
        self.cvs = CVRepository(db)

    def list_for(self, user_id: int) -> list[SkillCategory]:
        cv = self.cvs.find_selected(user_id, self.cv_id)
        return [] if cv is None else self.repository.list_for(cv.id)

    def create(self, user_id: int, data: SkillCategoryCreate) -> SkillCategory:
        cv = self._cv(user_id)
        name = self._check_name(cv.id, data.name, None)
        category = self.repository.create(cv.id, name, self.repository.next_position(cv.id))
        return self._commit(category)

    def rename(self, user_id: int, category_id: int, data: SkillCategoryUpdate) -> SkillCategory:
        cv = self._cv(user_id)
        category = self._get(cv.id, category_id)
        name = self._check_name(cv.id, data.name, category.id)
        if name == category.name:
            return category
        category.name = name
        return self._commit(category)

    def reorder(self, user_id: int, data: SkillCategoryOrder) -> list[SkillCategory]:
        cv = self._cv(user_id)
        categories = self.repository.list_for(cv.id)
        policy.check_order(data.ids, [category.id for category in categories])
        by_id = {category.id: category for category in categories}
        for position, category_id in enumerate(data.ids, start=1):
            by_id[category_id].position = position
        self.db.commit()
        return self.repository.list_for(cv.id)

    def delete(self, user_id: int, category_id: int) -> None:
        """Its CV skills move to `Other` (null category) through the foreign key."""
        cv = self._cv(user_id)
        self.repository.delete(self._get(cv.id, category_id))
        self.db.commit()

    def _cv(self, user_id: int) -> CV:
        cv = self.cvs.find_selected(user_id, self.cv_id)
        if cv is None:
            raise NotFoundError("CV not found")
        return cv

    def _get(self, cv_id: UUID, category_id: int) -> SkillCategory:
        category = self.repository.get_owned(cv_id, category_id)
        if category is None:
            raise NotFoundError("Skill category not found")
        return category

    def _check_name(self, cv_id: UUID, name: str, category_id: int | None) -> str:
        """Clean name, or 400 without letters or digits, or 409 when another category of the
        CV has the same normalized name."""
        name = name.strip()
        if not slugify(name):
            raise AptumError("Skill category name must contain letters or numbers")
        for other in self.repository.list_for(cv_id):
            if other.id != category_id and normalize_name(other.name) == normalize_name(name):
                raise ConflictError("A skill category with that name already exists")
        return name

    def _commit(self, category: SkillCategory) -> SkillCategory:
        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise ConflictError("A skill category with that name already exists") from exc
        self.db.refresh(category)
        return category
