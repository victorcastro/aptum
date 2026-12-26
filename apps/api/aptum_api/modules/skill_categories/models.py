from uuid import UUID

from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from aptum_api.db.base import Base

OTHER_LABEL = "Other"


class SkillCategory(Base):
    """A CV skill group owned by one CV. `position` is the order the CV prints them;
    skills without a category go to `Other`, which is not a row and is printed last."""

    __tablename__ = "skill_categories"
    __table_args__ = (UniqueConstraint("cv_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    cv_id: Mapped[UUID] = mapped_column(ForeignKey("cvs.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(40))
    position: Mapped[int] = mapped_column(Integer, default=0)


def print_order(category: SkillCategory | None) -> tuple[int, int, int]:
    """Sort key for CV groups: the CV's categories by `position`, then `Other` (None)."""
    return (1, 0, 0) if category is None else (0, category.position, category.id)


def print_name(category: SkillCategory | None) -> str:
    return OTHER_LABEL if category is None else category.name
