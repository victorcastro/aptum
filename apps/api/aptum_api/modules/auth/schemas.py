from datetime import datetime

from pydantic import BaseModel

from aptum_api.common.types import Password
from aptum_api.modules.users.schemas import CurrentUserRead


class LoginRequest(BaseModel):
    email: str
    password: str


class LoginRead(BaseModel):
    token: str
    expires_at: datetime
    user: CurrentUserRead


class PasswordChange(BaseModel):
    current_password: str
    new_password: Password
