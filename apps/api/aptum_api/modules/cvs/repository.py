from uuid import UUID

from sqlalchemy.orm import Session

from aptum_api.core.exceptions import NotFoundError
from aptum_api.db.base import Base
from aptum_api.modules.cvs.models import CV, Experience, ExperienceFunction


class CVRepository:
    """Never commits: the service owns the transaction."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_user_id(self, user_id: int) -> CV | None:
        """The user's default CV."""
        return self.db.query(CV).filter(CV.user_id == user_id, CV.is_default).first()

    def get_owned(self, user_id: int, cv_id: UUID) -> CV | None:
        return self.db.query(CV).filter(CV.user_id == user_id, CV.id == cv_id).first()

    def find_selected(self, user_id: int, cv_id: UUID | None) -> CV | None:
        """The CV the client chose, or the default when it chose none (None if the user has
        no CV yet). 404 when the chosen one is not the user's: never falls back."""
        if cv_id is None:
            return self.get_by_user_id(user_id)
        cv = self.get_owned(user_id, cv_id)
        if cv is None:
            raise NotFoundError("CV not found")
        return cv

    def list_by_user(self, user_id: int) -> list[CV]:
        """Default first, then oldest first. Refreshes rows the session already holds, so callers
        that locked the user see what other requests committed meanwhile."""
        return (
            self.db.query(CV)
            .filter(CV.user_id == user_id)
            .order_by(CV.is_default.desc(), CV.created_at, CV.id)
            .execution_options(populate_existing=True)
            .all()
        )

    def create(self, user_id: int) -> CV:
        """The user's first CV, their default."""
        return self.add(CV(user_id=user_id))

    def add(self, cv: CV) -> CV:
        self.db.add(cv)
        return cv

    def update(self, cv: CV, **fields) -> CV:
        for key, value in fields.items():
            setattr(cv, key, value)
        return cv

    def add_experience(
        self, cv: CV, functions: list[str], skills: list, **fields
    ) -> Experience:
        experience = Experience(
            cv_id=cv.id,
            functions=_build_functions(functions),
            skills=skills,
            **fields,
        )
        self.db.add(experience)
        return experience

    def update_experience(
        self,
        experience: Experience,
        functions: list[str] | None,
        skills: list | None,
        **fields,
    ) -> Experience:
        for key, value in fields.items():
            setattr(experience, key, value)
        if functions is not None:
            experience.functions = _build_functions(functions)
        if skills is not None:
            experience.skills = skills
        return experience

    def list_rows(self, model: type[Base], cv: CV, *order_by) -> list:
        return (
            self.db.query(model)
            .filter(model.cv_id == cv.id)
            .order_by(*order_by)
            .all()
        )

    def get_row(self, model: type[Base], cv: CV, row_id: int):
        return (
            self.db.query(model)
            .filter(model.id == row_id, model.cv_id == cv.id)
            .first()
        )

    def add_row(self, model: type[Base], cv: CV, **fields):
        row = model(cv_id=cv.id, **fields)
        self.db.add(row)
        return row

    def update_row(self, row, **fields):
        for key, value in fields.items():
            setattr(row, key, value)
        return row

    def delete_row(self, row) -> None:
        self.db.delete(row)


def _build_functions(functions: list[str]) -> list[ExperienceFunction]:
    return [ExperienceFunction(description=text) for text in functions]
