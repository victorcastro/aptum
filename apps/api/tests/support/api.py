"""Helpers for the tests that call the API with stubbed dependencies. The fixture of each test clears
`app.dependency_overrides`."""

from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError
from support.factories import actor

from aptum_api.core.dependencies import get_current_user
from aptum_api.main import app


def as_role(role: str) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: actor(role, 7)
    return TestClient(app)


def sign_in(user_id: int) -> None:
    app.dependency_overrides[get_current_user] = lambda: actor("user", user_id)


def unique_violation() -> IntegrityError:
    return IntegrityError("INSERT/UPDATE", {}, Exception("duplicate key"))
