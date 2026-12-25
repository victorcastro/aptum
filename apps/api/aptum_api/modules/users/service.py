from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from aptum_api.core.exceptions import ConflictError
from aptum_api.modules.profile.models import Profile
from aptum_api.modules.profile.repository import ProfileRepository
from aptum_api.modules.roles.models import Role
from aptum_api.modules.users.models import User
from aptum_api.modules.users.repository import UserRepository

EMAIL_IN_USE = "Email already in use"


class UserService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repository = UserRepository(db)
        self.profiles = ProfileRepository(db)

    def add(
        self, email: str, role: Role, password_hash: str | None, *, must_change_password: bool = False
    ) -> tuple[User, Profile]:
        """No commit: a user and their default profile always go in one transaction. `email` comes
        normalized (`common.types.Email`)."""
        if self.repository.get_by_email(email) is not None:
            raise ConflictError(EMAIL_IN_USE)
        try:
            user = self.repository.create(
                email, role, password_hash=password_hash, must_change_password=must_change_password
            )
        except IntegrityError as exc:
            raise ConflictError(EMAIL_IN_USE) from exc
        return user, self.profiles.create(user.id)
