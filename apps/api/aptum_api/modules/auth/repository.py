from datetime import datetime

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from aptum_api.modules.auth.models import UserSession


class SessionRepository:
    """Never commits: the service owns the transaction."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_active(self, token_hash: str) -> UserSession | None:
        return self.db.scalars(
            select(UserSession).where(UserSession.token_hash == token_hash, UserSession.expires_at > func.now())
        ).first()

    def create(self, user_id: int, token_hash: str, expires_at: datetime) -> None:
        self.db.add(UserSession(user_id=user_id, token_hash=token_hash, expires_at=expires_at))

    def delete(self, session_id: int) -> None:
        self.db.execute(delete(UserSession).where(UserSession.id == session_id))

    def delete_for_user(self, user_id: int, *, keep_id: int | None = None) -> None:
        query = delete(UserSession).where(UserSession.user_id == user_id)
        if keep_id is not None:
            query = query.where(UserSession.id != keep_id)
        self.db.execute(query)

    def delete_expired(self) -> None:
        self.db.execute(delete(UserSession).where(UserSession.expires_at <= func.now()))
