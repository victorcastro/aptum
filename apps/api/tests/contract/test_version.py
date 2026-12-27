import tomllib
from pathlib import Path

from aptum_api.main import app


def test_api_metadata_version_matches_pyproject():
    pyproject = tomllib.loads((Path(__file__).parents[2] / "pyproject.toml").read_text())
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
