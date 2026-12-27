"""Who may change the role or the state of a user. Pure policy, no database."""

import pytest
from support.factories import actor, role

from aptum_api.core.exceptions import ConflictError, ForbiddenError
from aptum_api.modules.users.policy import (
    check_active_change,
    check_can_manage,
    check_role_change,
)

ADMIN = actor("admin", 1)
OTHER_ADMIN = actor("admin", 2)
MODERATOR = actor("moderator", 3)
PLAIN = actor("user", 4)
USER_MANAGER = actor("user_manager", 5, permissions={"cv:manage_multiple", "user:list_read", "user:manage_roles", "user:deactivate"})

USER_ROLE, MODERATOR_ROLE, ADMIN_ROLE = role("user"), role("moderator"), role("admin")


@pytest.mark.parametrize("actor", [ADMIN, MODERATOR, PLAIN])
def test_nobody_manages_themselves(actor):
    with pytest.raises(ConflictError):
        check_can_manage(actor, actor)


def test_moderator_never_touches_an_admin():
    with pytest.raises(ForbiddenError):
        check_role_change(MODERATOR, OTHER_ADMIN, USER_ROLE, active_admins=2)
    with pytest.raises(ForbiddenError):
        check_active_change(MODERATOR, OTHER_ADMIN, False, active_admins=2)


def test_moderator_cannot_grant_admin():
    with pytest.raises(ForbiddenError):
        check_role_change(MODERATOR, PLAIN, ADMIN_ROLE, active_admins=1)


def test_nobody_assigns_a_role_holding_permissions_they_lack():
    with pytest.raises(ForbiddenError, match="assign a role"):
        check_role_change(USER_MANAGER, PLAIN, MODERATOR_ROLE, active_admins=1)
    check_role_change(USER_MANAGER, PLAIN, role("viewer", {"user:list_read"}), active_admins=1)


def test_nobody_manages_a_user_holding_permissions_they_lack():
    with pytest.raises(ForbiddenError, match="holding permissions"):
        check_role_change(USER_MANAGER, MODERATOR, USER_ROLE, active_admins=1)
    with pytest.raises(ForbiddenError, match="holding permissions"):
        check_active_change(USER_MANAGER, MODERATOR, False, active_admins=1)
    check_active_change(USER_MANAGER, PLAIN, False, active_admins=1)


def test_last_active_admin_cannot_be_demoted_or_deactivated():
    with pytest.raises(ConflictError, match="last active admin"):
        check_role_change(ADMIN, OTHER_ADMIN, MODERATOR_ROLE, active_admins=1)
    with pytest.raises(ConflictError, match="last active admin"):
        check_active_change(ADMIN, OTHER_ADMIN, False, active_admins=1)


def test_admin_demotes_another_admin_when_one_remains():
    check_role_change(ADMIN, OTHER_ADMIN, USER_ROLE, active_admins=2)
    check_active_change(ADMIN, OTHER_ADMIN, False, active_admins=2)


def test_inactive_admin_does_not_count_as_the_last_one():
    inactive_admin = actor("admin", 5, is_active=False)
    check_role_change(ADMIN, inactive_admin, USER_ROLE, active_admins=1)


def test_keeping_the_admin_role_is_never_blocked():
    check_role_change(ADMIN, OTHER_ADMIN, ADMIN_ROLE, active_admins=1)
    check_active_change(ADMIN, OTHER_ADMIN, True, active_admins=1)
