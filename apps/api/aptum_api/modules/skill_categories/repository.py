from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from aptum_api.modules.skill_categories.models import SkillCategory


class SkillCategoryRepository:
    """Every query is scoped to one CV."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def list_for(self, cv_id: UUID) -> list[SkillCategory]:
        return (
            self.db.query(SkillCategory)
            .filter(SkillCategory.cv_id == cv_id)
            .order_by(SkillCategory.position, SkillCategory.id)
            .all()
        )

    def get_owned(self, cv_id: UUID, category_id: int) -> SkillCategory | None:
        return (
            self.db.query(SkillCategory)
            .filter(SkillCategory.cv_id == cv_id, SkillCategory.id == category_id)
            .first()
        )

    def next_position(self, cv_id: UUID) -> int:
        current = self.db.scalar(
            select(func.max(SkillCategory.position)).where(SkillCategory.cv_id == cv_id)
        )
        return (current or 0) + 1

    def create(self, cv_id: UUID, name: str, position: int) -> SkillCategory:
        """No commit. Flushes, so a name clash raises IntegrityError here."""
        category = SkillCategory(cv_id=cv_id, name=name, position=position)
        self.db.add(category)
        self.db.flush()
        return category

    def delete(self, category: SkillCategory) -> None:
        """No commit. The foreign key sets its CV skills' `category_id` to null (`Other`)."""
        self.db.delete(category)
