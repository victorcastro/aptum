from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_current_session, get_db
from aptum_api.modules.auth.models import UserSession
from aptum_api.modules.auth.schemas import LoginRead, LoginRequest
from aptum_api.modules.auth.service import AuthService
from aptum_api.modules.users.schemas import CurrentUserRead

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=LoginRead)
def login(data: LoginRequest, db: Session = Depends(get_db)) -> LoginRead:
    """Opens a session of 14 days. Send `token` as `Authorization: Bearer <token>`.

    401 `Invalid email or password` (also for an unknown email or a user with no password); 403
    `Inactive user`, only after a correct password; 429 too many failures, with `Retry-After`."""
    issued = AuthService(db).login(data.email, data.password)
    return LoginRead(token=issued.token, expires_at=issued.expires_at, user=CurrentUserRead.of(issued.user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(session: UserSession = Depends(get_current_session), db: Session = Depends(get_db)) -> None:
    """Ends this session. 401 bad token; 403 inactive user."""
    AuthService(db).logout(session)
