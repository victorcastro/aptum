import logging
import re
from collections.abc import Generator
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from aptum_api.db.session import SessionLocal
from aptum_api.modules.auth.models import UserSession
from aptum_api.modules.auth.service import AuthService
from aptum_api.modules.embeddings.service import EmbeddingClient, NullEmbeddingClient
from aptum_api.modules.matching.service import LLMClient, NullLLMClient
from aptum_api.modules.users.models import User

bearer_scheme = HTTPBearer()
logger = logging.getLogger(__name__)

ACCOUNT_HEADER = "X-Aptum-Account"
ACCOUNT_MISMATCH_DETAIL = "Account mismatch"
PASSWORD_CHANGE_DETAIL = "Password change required"
PROFILE_HEADER = "X-Aptum-Profile"
UUID_PATTERN = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", re.IGNORECASE)


def check_expected_account(user_id: int, expected: str | None) -> None:
    if expected is None:
        return
    if expected.strip() != str(user_id):
        logger.warning("Account mismatch: token user %s, expected %r", user_id, expected[:32])
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=ACCOUNT_MISMATCH_DETAIL)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_session(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> UserSession:
    session = AuthService(db).authenticate(credentials.credentials)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not session.user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive user")
    check_expected_account(session.user_id, request.headers.get(ACCOUNT_HEADER))
    return session


def get_signed_in_user(session: UserSession = Depends(get_current_session)) -> User:
    """Also lets in a user who still has to change their password. Only for the few endpoints they
    need for that; everything else depends on `get_current_user`."""
    return session.user


def get_current_user(user: User = Depends(get_signed_in_user)) -> User:
    if user.must_change_password:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=PASSWORD_CHANGE_DETAIL)
    return user


def get_selected_profile_id(request: Request, _: User = Depends(get_current_user)) -> UUID | None:
    """The profile the client works on, from `X-Aptum-Profile`; None means the default one.
    Only parsed here: the services check that the caller owns it. A malformed value is an error,
    never the default profile, so a client bug cannot edit the wrong CV."""
    value = request.headers.get(PROFILE_HEADER)
    if value is None:
        return None
    if not UUID_PATTERN.fullmatch(value.strip()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=f"{PROFILE_HEADER} must be a CV id"
        )
    return UUID(value.strip())


def get_embedding_client() -> EmbeddingClient:
    return NullEmbeddingClient()


def get_llm_client() -> LLMClient:
    return NullLLMClient()
