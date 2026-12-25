from sqlalchemy import func, select
from sqlalchemy.orm import Session

from aptum_api.common.enums import UserRole
from aptum_api.modules.roles.models import Role
from aptum_api.modules.users.models import User


class UserRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, user_id: int) -> User | None:
        return self.db.get(User, user_id)

    def get_by_email(self, email: str) -> User | None:
        return self.db.query(User).filter(User.email == email).first()

    def list_page(
        self, *, role: str | None, is_active: bool | None, email_query: str | None, limit: int, offset: int
    ) -> tuple[list[User], int]:
        query = select(User)
        if role is not None:
            query = query.join(User.role).where(Role.name == role)
        if is_active is not None:
            query = query.where(User.is_active == is_active)
        if email_query:
            query = query.where(User.email.icontains(email_query, autoescape=True))
        total = self.db.scalar(select(func.count()).select_from(query.subquery())) or 0
        items = self.db.scalars(query.order_by(User.id).limit(limit).offset(offset)).all()
        return list(items), total

    def lock_active_admin_ids(self) -> list[int]:
        """Lock every active admin row (in id order, so concurrent callers never deadlock) and
        return their ids. Two admins demoting each other at once then serialize on these locks,
        so the "last active admin" check cannot be raced."""
        return list(
            self.db.scalars(
                select(User.id)
                .join(User.role)
                .where(Role.name == UserRole.admin.value, User.is_active.is_(True))
                .order_by(User.id)
                .with_for_update(of=User)
            )
        )

    def get_for_update(self, user_id: int) -> User | None:
        return self._locked(User.id == user_id)

    def get_by_email_for_update(self, email: str) -> User | None:
        return self._locked(User.email == email)

    def _locked(self, condition) -> User | None:
        """Refreshes a row the session already holds: it may have changed while waiting for the lock."""
        return self.db.scalars(
            select(User).where(condition).with_for_update(of=User).execution_options(populate_existing=True)
        ).first()

    def create(
        self, email: str, role: Role, *, password_hash: str | None = None, must_change_password: bool = False
    ) -> User:
        """No commit. Flushes for the id; a duplicate email raises IntegrityError here."""
        user = User(email=email, role=role, password_hash=password_hash, must_change_password=must_change_password)
        self.db.add(user)
        self.db.flush()
        return user
