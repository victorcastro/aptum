from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from aptum_api.common.types import Email, Password
from aptum_api.modules.users.models import User


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, validate_by_name=True, validate_by_alias=True)

    id: int
    email: str
    is_active: bool
    role: str = Field(validation_alias="role_name")


class CurrentUserRead(UserRead):
    permissions: list[str]
    must_change_password: bool

    @classmethod
    def of(cls, user: User) -> "CurrentUserRead":
        return cls(
            id=user.id,
            email=user.email,
            is_active=user.is_active,
            role=user.role_name,
            permissions=sorted(user.permissions),
            must_change_password=user.must_change_password,
        )


class AdminUserRead(UserRead):
    created_at: datetime


class UserCreate(BaseModel):
    email: Email
    role: str = Field(min_length=1, max_length=32, description="Role name")
    password: Password


class PasswordReset(BaseModel):
    password: Password


class RoleUpdate(BaseModel):
    role: str = Field(min_length=1, max_length=32, description="Role name")


class ActiveUpdate(BaseModel):
    is_active: bool
