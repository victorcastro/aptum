import re
import tomllib
from pathlib import Path

from aptum_api.db.prepare import MIGRATIONS
from aptum_api.main import app

MIGRATION_NAME = re.compile(r"\d{4}_v(\d+)_(\d+)_(\d+)_[a-z0-9_]+\.py")


def test_migrations_are_named_after_a_released_or_current_api_version():
    current = tuple(int(part) for part in app.version.split("."))
    names = sorted(path.name for path in (MIGRATIONS / "versions").glob("*.py"))
    assert names
    for name in names:
        match = MIGRATION_NAME.fullmatch(name)
        assert match, name
        assert tuple(int(part) for part in match.groups()) <= current, name


def test_api_metadata_version_matches_pyproject():
    pyproject = tomllib.loads((Path(__file__).parent.parent / "pyproject.toml").read_text())
    assert app.version == pyproject["project"]["version"]
    assert app.openapi()["info"]["version"] == pyproject["project"]["version"]


def test_version_endpoint_requires_auth_and_returns_the_app_version():
    from fastapi.testclient import TestClient

    from aptum_api.core.dependencies import get_current_user

    client = TestClient(app)
    assert client.get("/version").status_code in (401, 403)
    app.dependency_overrides[get_current_user] = lambda: object()
    try:
        response = client.get("/version")
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 200
    assert response.json() == {"version": app.version}
