from uuid import UUID

from sqlalchemy.orm import Session

from aptum_api.core.exceptions import NotFoundError
from aptum_api.db.base import Base
from aptum_api.modules.profile.models import Experience, ExperienceFunction, Profile


class ProfileRepository:
    """Never commits: the service owns the transaction."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_user_id(self, user_id: int) -> Profile | None:
        """The user's default profile."""
        return self.db.query(Profile).filter(Profile.user_id == user_id, Profile.is_default).first()

    def get_owned(self, user_id: int, profile_id: UUID) -> Profile | None:
        return self.db.query(Profile).filter(Profile.user_id == user_id, Profile.id == profile_id).first()

    def find_selected(self, user_id: int, profile_id: UUID | None) -> Profile | None:
        """The profile the client chose, or the default when it chose none (None if the user has
        no profile yet). 404 when the chosen one is not the user's: never falls back."""
        if profile_id is None:
            return self.get_by_user_id(user_id)
        profile = self.get_owned(user_id, profile_id)
        if profile is None:
            raise NotFoundError("CV not found")
        return profile

    def list_by_user(self, user_id: int) -> list[Profile]:
        """Default first, then oldest first. Refreshes rows the session already holds, so callers
        that locked the user see what other requests committed meanwhile."""
        return (
            self.db.query(Profile)
            .filter(Profile.user_id == user_id)
            .order_by(Profile.is_default.desc(), Profile.created_at, Profile.id)
            .execution_options(populate_existing=True)
            .all()
        )

    def create(self, user_id: int) -> Profile:
        """The user's first profile, their default."""
        return self.add(Profile(user_id=user_id))

    def add(self, profile: Profile) -> Profile:
        self.db.add(profile)
        return profile

    def update(self, profile: Profile, **fields) -> Profile:
        for key, value in fields.items():
            setattr(profile, key, value)
        return profile

    def add_experience(
        self, profile: Profile, functions: list[str], skills: list, **fields
    ) -> Experience:
        experience = Experience(
            profile_id=profile.id,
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

    def list_rows(self, model: type[Base], profile: Profile, *order_by) -> list:
        return (
            self.db.query(model)
            .filter(model.profile_id == profile.id)
            .order_by(*order_by)
            .all()
        )

    def get_row(self, model: type[Base], profile: Profile, row_id: int):
        return (
            self.db.query(model)
            .filter(model.id == row_id, model.profile_id == profile.id)
            .first()
        )

    def add_row(self, model: type[Base], profile: Profile, **fields):
        row = model(profile_id=profile.id, **fields)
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
