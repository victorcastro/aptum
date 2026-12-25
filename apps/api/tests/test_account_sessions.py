"""Local login: sessions, attempts, the forced password change and the expected-account header.
Repositories are stubbed; the SQL runs in tests/test_setup_db.py."""

from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
from factories import FakeSession, role
from fastapi.testclient import TestClient

from aptum_api.common.constants import PASSWORD_MAX_LENGTH
from aptum_api.core.dependencies import (
    get_current_session,
    get_current_user,
    get_db,
    get_signed_in_user,
)
from aptum_api.main import app
from aptum_api.modules.audit.repository import AuditRepository
from aptum_api.modules.auth import passwords
from aptum_api.modules.auth.models import UserSession
from aptum_api.modules.auth.passwords import hash_password, verify_password
from aptum_api.modules.auth.repository import SessionRepository
from aptum_api.modules.auth.service import (
    hash_token,
    login_attempts,
    password_change_attempts,
)
from aptum_api.modules.users.models import User
from aptum_api.modules.users.repository import UserRepository

PASSWORD = "correct horse battery"
NEW_PASSWORD = "another good password"
HASH = hash_password(PASSWORD)


@pytest.fixture
def world(monkeypatch):
    user = User(
        id=7, email="u7@example.com", role=role("user"), is_active=True, password_hash=HASH, must_change_password=False
    )
    state = SimpleNamespace(user=user, sessions={}, audit=[], db=FakeSession(), on_lock=lambda: None)

    def create(self, user_id, token_hash, expires_at):
        state.sessions[token_hash] = UserSession(
            id=len(state.sessions) + 1, user_id=user_id, token_hash=token_hash, expires_at=expires_at, user=user
        )

    def delete_where(condition):
        state.sessions = {key: s for key, s in state.sessions.items() if not condition(s)}

    def lock(self, user_id):
        state.on_lock()
        return user

    monkeypatch.setattr(UserRepository, "get_by_email", lambda self, email: user if email == user.email else None)
    monkeypatch.setattr(UserRepository, "get_for_update", lock)
    monkeypatch.setattr(SessionRepository, "create", create)
    monkeypatch.setattr(SessionRepository, "get_active", lambda self, token_hash: state.sessions.get(token_hash))
    monkeypatch.setattr(SessionRepository, "delete", lambda self, id: delete_where(lambda s: s.id == id))
    monkeypatch.setattr(
        SessionRepository, "delete_for_user", lambda self, user_id, *, keep_id=None: delete_where(lambda s: s.id != keep_id)
    )
    monkeypatch.setattr(SessionRepository, "delete_expired", lambda self: None)
    monkeypatch.setattr(AuditRepository, "add", lambda self, entry: state.audit.append(entry))
    app.dependency_overrides[get_db] = lambda: state.db
    state.client = TestClient(app)
    yield state
    app.dependency_overrides.clear()


def login(world, email="u7@example.com", password=PASSWORD):
    return world.client.post("/auth/login", json={"email": email, "password": password})


def bearer(world) -> dict[str, str]:
    return {"Authorization": f"Bearer {login(world).json()['token']}"}


def test_login_returns_a_token_that_is_stored_only_as_a_hash(world):
    response = login(world, email="  U7@Example.com ")
    assert response.status_code == 200
    body = response.json()
    assert body["user"] == {
        "id": 7,
        "email": "u7@example.com",
        "is_active": True,
        "role": "user",
        "permissions": ["profile:manage_multiple"],
        "must_change_password": False,
    }
    lifetime = datetime.fromisoformat(body["expires_at"]) - datetime.now(UTC)
    assert 13.9 < lifetime.total_seconds() / 86400 <= 14
    assert len(body["token"]) >= 43
    assert list(world.sessions) == [hash_token(body["token"])]
    assert world.client.get("/users/me", headers={"Authorization": f"Bearer {body['token']}"}).json() == body["user"]


@pytest.mark.parametrize(
    ("email", "password"),
    [
        ("u7@example.com", "wrong"),
        ("ghost@example.com", PASSWORD),
        ("not an email", ""),
        ("nul\0@example.com", PASSWORD),
        ("u7@example.com", PASSWORD + "x" * PASSWORD_MAX_LENGTH),
    ],
)
def test_a_failed_login_never_says_why(world, email, password):
    response = login(world, email, password)
    assert response.status_code == 401 and response.json() == {"detail": "Invalid email or password"}
    assert world.sessions == {}


def test_a_user_with_no_password_cannot_sign_in(world):
    world.user.password_hash = None
    assert login(world).json() == {"detail": "Invalid email or password"}
    assert login(world, password="no account has this password").status_code == 401


def test_an_unknown_email_costs_the_same_hash_as_a_known_one(monkeypatch, world):
    seen = []

    class Spy:
        def verify(self, password_hash, password):
            seen.append(password_hash)
            return passwords.PasswordHasher().verify(password_hash, password)

    passwords._dummy_hash()
    monkeypatch.setattr(passwords, "_hasher", Spy())
    login(world, "ghost@example.com", "wrong")
    login(world, "u7@example.com", "wrong")
    assert len(seen) == 2 and seen[0].split("$")[:4] == seen[1].split("$")[:4]


def test_inactive_is_only_told_after_the_right_password(world):
    world.user.is_active = False
    assert login(world, password="wrong").status_code == 401
    response = login(world)
    assert response.status_code == 403 and response.json() == {"detail": "Inactive user"}
    assert world.sessions == {}


@pytest.mark.parametrize("email", ["u7@example.com", "ghost@example.com"])
def test_repeated_failures_are_blocked_for_known_and_unknown_emails(world, email):
    for _ in range(login_attempts.limit):
        assert login(world, email, "wrong").status_code == 401
    response = login(world, email.upper(), PASSWORD)
    assert response.status_code == 429
    assert 0 < int(response.headers["Retry-After"]) <= login_attempts.window


def test_a_good_login_starts_the_count_again(world):
    for _ in range(login_attempts.limit - 1):
        login(world, password="wrong")
    assert login(world).status_code == 200
    assert login(world, password="wrong").status_code == 401


def test_setting_a_new_password_lifts_the_block(world):
    for _ in range(login_attempts.limit):
        login(world, password="wrong")
    world.user.password_hash = hash_password(NEW_PASSWORD)
    assert login(world, password=NEW_PASSWORD).status_code == 200


def test_a_reset_during_the_login_wins(world):
    world.on_lock = lambda: setattr(world.user, "password_hash", "reset meanwhile")
    assert login(world).status_code == 401 and world.sessions == {}


def test_unknown_token_is_401_and_logout_ends_only_this_session(world):
    assert world.client.get("/users/me", headers={"Authorization": "Bearer nope"}).status_code == 401
    first, second = bearer(world), bearer(world)
    assert world.client.post("/auth/logout", headers=first).status_code == 204
    assert world.client.get("/users/me", headers=first).status_code == 401
    assert world.client.get("/users/me", headers=second).status_code == 200


def test_a_deactivated_user_is_refused_with_a_live_session(world):
    headers = bearer(world)
    world.user.is_active = False
    assert world.client.get("/users/me", headers=headers).json() == {"detail": "Inactive user"}


def test_change_password_keeps_this_session_and_ends_the_others(world):
    world.user.must_change_password = True
    this, other = bearer(world), bearer(world)
    body = {"current_password": PASSWORD, "new_password": NEW_PASSWORD}
    assert world.client.post("/users/me/password", headers=this, json=body).status_code == 204
    assert world.user.must_change_password is False and verify_password(world.user.password_hash, NEW_PASSWORD)
    assert world.client.get("/users/me", headers=this).status_code == 200
    assert world.client.get("/users/me", headers=other).status_code == 401
    [entry] = world.audit
    assert (entry.action, entry.entity_id, entry.changes) == ("user.password_change", 7, {})


def test_change_password_needs_the_current_one_and_a_valid_new_one(world):
    headers = bearer(world)
    wrong = {"current_password": "wrong", "new_password": NEW_PASSWORD}
    response = world.client.post("/users/me/password", headers=headers, json=wrong)
    assert response.status_code == 400 and response.json() == {"detail": "Current password is incorrect"}
    short = {"current_password": PASSWORD, "new_password": "short"}
    assert world.client.post("/users/me/password", headers=headers, json=short).status_code == 422
    assert world.user.password_hash == HASH and world.audit == []


def change_password(world, headers, current, new=NEW_PASSWORD):
    body = {"current_password": current, "new_password": new}
    return world.client.post("/users/me/password", headers=headers, json=body)


def test_the_new_password_must_be_different(world):
    world.user.must_change_password = True
    headers, other = bearer(world), bearer(world)
    response = change_password(world, headers, PASSWORD, PASSWORD)
    assert response.status_code == 400 and response.json() == {"detail": "New password must be different"}
    assert world.user.must_change_password and world.user.password_hash == HASH and world.audit == []
    assert world.client.get("/users/me", headers=other).status_code == 200


def test_repeating_a_wrong_password_only_says_the_current_one_is_wrong(world):
    response = change_password(world, bearer(world), "a wrong password", "a wrong password")
    assert response.status_code == 400 and response.json() == {"detail": "Current password is incorrect"}


def test_wrong_current_passwords_are_blocked_without_blocking_the_login(world):
    headers = bearer(world)
    for _ in range(password_change_attempts.limit):
        assert change_password(world, headers, "wrong").status_code == 400
    response = change_password(world, headers, PASSWORD)
    assert response.status_code == 429 and world.user.password_hash == HASH
    assert 0 < int(response.headers["Retry-After"]) <= password_change_attempts.window
    assert login(world).status_code == 200


def test_failed_logins_do_not_block_the_password_change(world):
    headers = bearer(world)
    for _ in range(login_attempts.limit + 1):
        login(world, password="wrong")
    assert change_password(world, headers, PASSWORD).status_code == 204


def test_the_right_current_password_starts_the_count_again(world):
    headers = bearer(world)
    for _ in range(password_change_attempts.limit - 1):
        change_password(world, headers, "wrong")
    assert change_password(world, headers, PASSWORD, PASSWORD).status_code == 400
    assert change_password(world, headers, "wrong").status_code == 400
    assert change_password(world, headers, PASSWORD).status_code == 204


def test_revoke_ends_every_session_at_once(world):
    this, other = bearer(world), bearer(world)
    assert world.client.post("/users/me/sessions/revoke", headers=this).status_code == 204
    assert [world.client.get("/users/me", headers=h).status_code for h in (this, other)] == [401, 401]
    [entry] = world.audit
    assert (entry.actor_user_id, entry.action, entry.entity_id) == (7, "user.sessions_revoke", 7)


def test_a_pending_password_change_closes_everything_else(world):
    headers = bearer(world)
    world.user.must_change_password = True
    assert world.client.get("/users/me", headers=headers).json()["must_change_password"] is True
    for path in ("/version", "/profiles", "/admin/users"):
        response = world.client.get(path, headers=headers)
        assert response.status_code == 403 and response.json() == {"detail": "Password change required"}
    assert world.client.post("/auth/logout", headers=headers).status_code == 204


def _dependencies(dependant) -> set:
    return {dependant.call} | {call for child in dependant.dependencies for call in _dependencies(child)}


def _api_routes(routes):
    for route in routes:
        if hasattr(route, "dependant"):
            yield route
        elif hasattr(route, "original_router"):
            yield from _api_routes(route.original_router.routes)


def test_only_the_documented_endpoints_skip_the_forced_change_or_the_login():
    public, exempt = set(), set()
    routes = list(_api_routes(app.routes))
    assert len(routes) > 50
    for route in routes:
        calls = _dependencies(route.dependant)
        if get_current_session not in calls:
            public.add(route.path)
        elif get_current_user not in calls:
            assert get_signed_in_user in calls or get_current_session in calls
            exempt.add(route.path)
    assert exempt == {"/users/me", "/auth/logout", "/users/me/password", "/users/me/sessions/revoke"}
    assert public == {
        "/health", "/docs", "/auth/login", "/app-config", "/setup/status", "/setup/verify-code",
        "/setup/database/test", "/setup/database", "/setup/install",
        "/commons/countries", "/commons/degrees", "/commons/languages", "/commons/language-levels",
    }  # fmt: skip


def test_matching_expected_account_passes(world):
    assert world.client.get("/users/me", headers={**bearer(world), "X-Aptum-Account": "7"}).status_code == 200


@pytest.mark.parametrize("expected", ["8", "", "abc", "7 8"])
def test_a_token_for_another_account_is_refused(world, expected):
    response = world.client.get("/users/me", headers={**bearer(world), "X-Aptum-Account": expected})
    assert response.status_code == 409 and response.json() == {"detail": "Account mismatch"}


def test_mismatch_blocks_writes_before_they_reach_the_service(world):
    response = world.client.post("/users/me/sessions/revoke", headers={**bearer(world), "X-Aptum-Account": "8"})
    assert response.status_code == 409 and len(world.sessions) == 1 and world.audit == []


def test_the_header_is_not_part_of_the_openapi_schema(world):
    params = world.client.get("/openapi.json").json()["paths"]["/users/me"]["get"].get("parameters", [])
    assert all(param["name"].lower() != "x-aptum-account" for param in params)
