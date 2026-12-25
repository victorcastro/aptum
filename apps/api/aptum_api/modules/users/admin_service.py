from sqlalchemy.orm import Session

from aptum_api.common.enums import AuditAction, AuditEntity, UserRole
from aptum_api.common.pagination import PageParams
from aptum_api.common.types import normalize_email
from aptum_api.core.exceptions import ConflictError, NotFoundError
from aptum_api.core.permissions import Actor
from aptum_api.modules.audit.service import AuditService
from aptum_api.modules.auth.passwords import hash_password
from aptum_api.modules.auth.repository import SessionRepository
from aptum_api.modules.roles.models import Role
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.users.models import User
from aptum_api.modules.users.policy import (
    check_active_change,
    check_can_assign,
    check_password_reset,
    check_role_change,
    is_last_active_admin,
)
from aptum_api.modules.users.repository import UserRepository
from aptum_api.modules.users.service import UserService


class UserAdminService:
    """Accounts, roles, status and passwords. Every change is checked by users/policy.py and audited in
    the same transaction."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.repository = UserRepository(db)
        self.roles = RoleRepository(db)
        self.sessions = SessionRepository(db)
        self.audit = AuditService(db)

    def list_page(
        self, page: PageParams, *, role: str | None, is_active: bool | None, email_query: str | None
    ) -> tuple[list[User], int]:
        return self.repository.list_page(
            role=role, is_active=is_active, email_query=email_query, limit=page.limit, offset=page.offset
        )

    def _locked_target(self, user_id: int) -> tuple[User, int]:
        active_admins = len(self.repository.lock_active_admin_ids())
        target = self.repository.get_for_update(user_id)
        if target is None:
            raise NotFoundError("User not found")
        return target, active_admins

    def _role(self, name: str) -> Role:
        role = self.roles.get_by_name(name)
        if role is None:
            raise NotFoundError("Role not found")
        return role

    def create(self, actor: Actor, email: str, role_name: str, password: str) -> User:
        """The user must choose another password on their first login."""
        role = self._role(role_name)
        check_can_assign(actor, role)
        user, _ = UserService(self.db).add(email, role, hash_password(password), must_change_password=True)
        self.audit.record(actor.id, AuditAction.user_create, AuditEntity.user, user.id, {"role": role.name})
        self.db.commit()
        self.db.refresh(user)
        return user

    def reset_password(self, actor: Actor, user_id: int, password: str) -> None:
        """Signs the user out everywhere and makes them choose another password."""
        password_hash = hash_password(password)
        target, _ = self._locked_target(user_id)
        check_password_reset(actor, target)
        self._set_password(target, password_hash, must_change=True)
        self.audit.record(actor.id, AuditAction.user_password_reset, AuditEntity.user, target.id, {})
        self.db.commit()

    def set_password_by_operator(self, email: str, password: str) -> User:
        """Operator path (CLI) to recover an account, or to give a password to one that has none."""
        password_hash = hash_password(password)
        target = self.repository.get_by_email_for_update(normalize_email(email))
        if target is None:
            raise NotFoundError("User not found")
        self._set_password(target, password_hash, must_change=False)
        self.audit.record(
            None, AuditAction.user_password_reset, AuditEntity.user, target.id, {"via": "operator"}
        )
        self.db.commit()
        self.db.refresh(target)
        return target

    def _set_password(self, target: User, password_hash: str, *, must_change: bool) -> None:
        target.password_hash = password_hash
        target.must_change_password = must_change
        self.sessions.delete_for_user(target.id)

    def change_role(self, actor: Actor, user_id: int, role_name: str) -> User:
        role = self._role(role_name)
        target, active_admins = self._locked_target(user_id)
        check_role_change(actor, target, role, active_admins)
        if target.role_id != role.id:
            self.audit.record(
                actor.id,
                AuditAction.user_role_change,
                AuditEntity.user,
                target.id,
                {"role": {"before": target.role_name, "after": role.name}},
            )
            target.role = role
        self.db.commit()
        self.db.refresh(target)
        return target

    def set_role_by_operator(self, email: str, role_name: str) -> User:
        """Operator path (CLI/seeder) to bootstrap the first admin, with shell access as the only
        authorization. Audited with no actor. Still refuses to remove the last active admin."""
        role = self._role(role_name)
        active_admins = len(self.repository.lock_active_admin_ids())
        target = self.repository.get_by_email_for_update(normalize_email(email))
        if target is None:
            raise NotFoundError("User not found")
        if role.name != UserRole.admin and is_last_active_admin(target, active_admins):
            raise ConflictError("Cannot remove the last active admin")
        if target.role_id != role.id:
            self.audit.record(
                None,
                AuditAction.user_role_change,
                AuditEntity.user,
                target.id,
                {"role": {"before": target.role_name, "after": role.name}, "via": "operator"},
            )
            target.role = role
        self.db.commit()
        self.db.refresh(target)
        return target

    def set_active(self, actor: Actor, user_id: int, is_active: bool) -> User:
        target, active_admins = self._locked_target(user_id)
        check_active_change(actor, target, is_active, active_admins)
        if target.is_active != is_active:
            self.audit.record(
                actor.id,
                AuditAction.user_activate if is_active else AuditAction.user_deactivate,
                AuditEntity.user,
                target.id,
                {"is_active": {"before": target.is_active, "after": is_active}},
            )
            target.is_active = is_active
        self.db.commit()
        self.db.refresh(target)
        return target
