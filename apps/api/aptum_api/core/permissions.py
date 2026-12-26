"""Single decision point for permission-based authorization.

Routers and services ask for a `Permission`, never for a role name. Permissions are born here,
in code, because each one only guards something once an endpoint asks for it with `require`.
Roles and what they grant live in the database (`modules/roles`): `roles.sync` copies this enum
into the `permissions` table on every start and keeps `admin` holding all of them.
Data-dependent rules (e.g. "the creator may edit while unused") live in each module's
`policy.py` and build on `has_permission`.
"""

from collections.abc import Callable
from enum import StrEnum
from typing import Protocol

from fastapi import Depends

from aptum_api.common.enums import UserRole
from aptum_api.core.dependencies import get_current_user
from aptum_api.core.exceptions import ForbiddenError
from aptum_api.modules.users.models import User


class Permission(StrEnum):
    company_update_any = "company:update_any"
    company_delete = "company:delete"
    company_merge = "company:merge"
    skill_update_any = "skill:update_any"
    industry_manage = "industry:manage"
    degree_manage = "degree:manage"
    user_list_read = "user:list_read"
    user_create = "user:create"
    user_reset_password = "user:reset_password"
    user_manage_roles = "user:manage_roles"
    user_deactivate = "user:deactivate"
    audit_read = "audit:read"
    system_read = "system:read"
    role_read = "role:read"
    role_manage = "role:manage"
    profile_manage_multiple = "profile:manage_multiple"


PERMISSION_DESCRIPTIONS: dict[Permission, str] = {
    Permission.company_update_any: "Edit any company, even one in use",
    Permission.company_delete: "Delete companies no experience uses",
    Permission.company_merge: "Merge duplicate companies",
    Permission.skill_update_any: "Rename skills in the shared catalog",
    Permission.industry_manage: "Create and rename industries",
    Permission.degree_manage: "Create, edit and delete degrees",
    Permission.user_list_read: "List users",
    Permission.user_create: "Create users",
    Permission.user_reset_password: "Reset a user's password",
    Permission.user_manage_roles: "Change a user's role",
    Permission.user_deactivate: "Activate and deactivate users",
    Permission.audit_read: "Read the audit log",
    Permission.system_read: "See the versions, server, disk and database of this installation",
    Permission.role_read: "List roles and permissions",
    Permission.role_manage: "Create, edit and delete roles",
    Permission.profile_manage_multiple: "Create additional CVs",
}

_USER = frozenset({Permission.profile_manage_multiple})

_MODERATOR = _USER | frozenset(
    {
        Permission.company_update_any,
        Permission.company_delete,
        Permission.skill_update_any,
        Permission.industry_manage,
        Permission.degree_manage,
        Permission.user_list_read,
        Permission.role_read,
    }
)

DEFAULT_ROLE_PERMISSIONS: dict[UserRole, frozenset[Permission]] = {
    UserRole.user: _USER,
    UserRole.moderator: _MODERATOR,
    UserRole.admin: frozenset(Permission),
}


class HasPermissions(Protocol):
    @property
    def permissions(self) -> frozenset[str]: ...


class Actor(HasPermissions, Protocol):
    id: int

    @property
    def is_admin(self) -> bool: ...


def has_permission(user: HasPermissions, permission: Permission) -> bool:
    return permission.value in user.permissions


def require(permission: Permission) -> Callable[..., User]:
    """FastAPI dependency: the authenticated user, or 403 when their role lacks `permission`."""

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if not has_permission(current_user, permission):
            raise ForbiddenError(f"Missing permission: {permission.value}")
        return current_user

    return dependency
