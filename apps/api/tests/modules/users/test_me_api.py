"""What the API tells the frontend about the caller's rights. No database: repositories are stubbed."""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from support.factories import actor

from aptum_api.core.dependencies import get_db, get_signed_in_user
from aptum_api.main import app


def make_user(role: str = "user", user_id: int = 1, **fields) -> SimpleNamespace:
    return actor(role, user_id, **fields)


@pytest.fixture
def client_as():
    app.dependency_overrides[get_db] = lambda: None

    def factory(user: SimpleNamespace) -> TestClient:
        app.dependency_overrides[get_signed_in_user] = lambda: user
        return TestClient(app)

    yield factory
    app.dependency_overrides.clear()


def test_me_for_a_plain_user(client_as):
    body = client_as(make_user()).get("/users/me").json()
    assert body == {"id": 1, "email": "u1@example.com", "is_active": True, "role": "user", "permissions": ["cv:manage_multiple"], "must_change_password": False}


def test_me_accepts_a_reserved_email_domain(client_as):
    """Seeded test accounts use .test, which email-validator rejects; the API must not 500."""
    user = actor("admin", 3, email="admin@aptum.test")
    response = client_as(user).get("/users/me")
    assert response.status_code == 200 and response.json()["email"] == "admin@aptum.test"


def test_me_for_a_moderator_lists_permissions_sorted(client_as):
    body = client_as(make_user("moderator")).get("/users/me").json()
    assert body["role"] == "moderator"
    assert body["permissions"] == [
        "company:delete",
        "company:update_any",
        "cv:manage_multiple",
        "degree:manage",
        "industry:manage",
        "role:read",
        "skill:update_any",
        "user:list_read",
    ]


def test_me_for_a_custom_role_shows_its_name_and_permissions(client_as):
    body = client_as(make_user("catalog_editor", permissions={"skill:update_any", "industry:manage"})).get("/users/me").json()
    assert body["role"] == "catalog_editor"
    assert body["permissions"] == ["industry:manage", "skill:update_any"]
