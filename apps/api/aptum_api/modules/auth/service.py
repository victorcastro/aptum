import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from hashlib import sha256

from sqlalchemy.orm import Session

from aptum_api.common.enums import AuditAction, AuditEntity
from aptum_api.common.types import normalize_email
from aptum_api.core.attempts import AttemptLimiter
from aptum_api.core.exceptions import AptumError, ForbiddenError, UnauthorizedError
from aptum_api.modules.audit.service import AuditService
from aptum_api.modules.auth.models import UserSession
from aptum_api.modules.auth.passwords import (
    hash_password,
    needs_rehash,
    verify_password,
)
from aptum_api.modules.auth.repository import SessionRepository
from aptum_api.modules.users.models import User
from aptum_api.modules.users.repository import UserRepository

SESSION_LIFETIME = timedelta(days=14)
INVALID_CREDENTIALS = "Invalid email or password"

login_attempts = AttemptLimiter(limit=10, window_seconds=15 * 60)
password_change_attempts = AttemptLimiter(limit=10, window_seconds=15 * 60)


@dataclass(frozen=True)
class IssuedSession:
    token: str
    expires_at: datetime
    user: User


def hash_token(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def _attempts_key(email: str, user: User | None) -> str:
    """Includes the stored hash, so setting a new password also lifts the block of that account."""
    stored = user.password_hash if user is not None and user.password_hash else ""
    return sha256(f"{email}\0{stored}".encode()).hexdigest()


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)
        self.sessions = SessionRepository(db)
        self.audit = AuditService(db)

    def login(self, email: str, password: str) -> IssuedSession:
        email = normalize_email(email)
        user = None if "\0" in email else self.users.get_by_email(email)
        key = _attempts_key(email, user)
        login_attempts.acquire(key)
        verified_hash = user.password_hash if user is not None else None
        if not verify_password(verified_hash, password):
            raise UnauthorizedError(INVALID_CREDENTIALS)
        login_attempts.clear(key)

        user = self.users.get_for_update(user.id)
        if user is None or user.password_hash != verified_hash:
            raise UnauthorizedError(INVALID_CREDENTIALS)
        if not user.is_active:
            raise ForbiddenError("Inactive user")
        if needs_rehash(verified_hash):
            user.password_hash = hash_password(password)
        self.sessions.delete_expired()
        token = secrets.token_urlsafe(32)
        expires_at = datetime.now(UTC) + SESSION_LIFETIME
        self.sessions.create(user.id, hash_token(token), expires_at)
        self.db.commit()
        self.db.refresh(user)
        return IssuedSession(token=token, expires_at=expires_at, user=user)

    def authenticate(self, token: str) -> UserSession | None:
        return self.sessions.get_active(hash_token(token))

    def logout(self, session: UserSession) -> None:
        self.sessions.delete(session.id)
        self.db.commit()

    def change_password(self, session: UserSession, current_password: str, new_password: str) -> None:
        """Keeps this session and ends the user's others."""
        user_id, verified_hash = session.user_id, session.user.password_hash
        key = _attempts_key(session.user.email, session.user)
        password_change_attempts.acquire(key)
        if not verify_password(verified_hash, current_password):
            raise AptumError("Current password is incorrect")
        password_change_attempts.clear(key)
        if new_password == current_password:
            raise AptumError("New password must be different")
        new_hash = hash_password(new_password)
        user = self.users.get_for_update(user_id)
        if user is None or user.password_hash != verified_hash:
            raise AptumError("Current password is incorrect")
        user.password_hash = new_hash
        user.must_change_password = False
        self.sessions.delete_for_user(user.id, keep_id=session.id)
        self.audit.record(user.id, AuditAction.user_password_change, AuditEntity.user, user.id, {})
        self.db.commit()

    def revoke_all(self, user: User) -> None:
        """Sign the user out of every device, this one included."""
        self.sessions.delete_for_user(user.id)
        self.audit.record(user.id, AuditAction.user_sessions_revoke, AuditEntity.user, user.id, {})
        self.db.commit()
