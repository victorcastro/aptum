from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_current_session, get_db, get_signed_in_user
from aptum_api.modules.auth.models import UserSession
from aptum_api.modules.auth.schemas import PasswordChange
from aptum_api.modules.auth.service import AuthService
from aptum_api.modules.users.models import User
from aptum_api.modules.users.schemas import CurrentUserRead

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=CurrentUserRead)
def read_current_user(current_user: User = Depends(get_signed_in_user)) -> CurrentUserRead:
    """The caller with role and permissions. While `must_change_password` is true, every endpoint but
    this one, the logout, the password change and the sessions revoke answers 403.

    401 bad token; 403 inactive user."""
    return CurrentUserRead.of(current_user)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
def change_my_password(
    data: PasswordChange, session: UserSession = Depends(get_current_session), db: Session = Depends(get_db)
) -> None:
    """Sets the caller's password (8 to 128 characters), keeps this session and ends the others.

    400 `Current password is incorrect`, or `New password must be different` when it equals the
    current one; 401 bad token; 403 inactive user; 429 too many wrong current passwords, with
    `Retry-After`."""
    AuthService(db).change_password(session, data.current_password, data.new_password)


@router.post("/me/sessions/revoke", status_code=status.HTTP_204_NO_CONTENT)
def revoke_my_sessions(current_user: User = Depends(get_signed_in_user), db: Session = Depends(get_db)) -> None:
    """Signs the caller out everywhere, this session included, at once. 401 bad token; 403 inactive user."""
    AuthService(db).revoke_all(current_user)
