"""System details for support: who may read them, and what they never reveal."""

from datetime import UTC, datetime

import pytest
import sqlalchemy as sa
from factories import FakeSession, actor
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_migrations import URL, alembic, wipe

from aptum_api.core.config import get_settings
from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.setup.models import Installation
from aptum_api.modules.setup.repository import SetupRepository
from aptum_api.modules.system.repository import SystemRepository
from aptum_api.modules.system.schemas import DatabaseRead

DATABASE = DatabaseRead(
    host="db.example.com",
    port=5432,
    name="aptum",
    postgres_version="18.1",
    vector_version="0.8.1",
    migration="0002",
    size_bytes=9_000_000,
)
INSTALLED_AT = datetime(2026, 12, 25, 10, tzinfo=UTC)


@pytest.fixture
def client_as(monkeypatch):
    installation = Installation(name="Example CVs", created_at=INSTALLED_AT)
    monkeypatch.setattr(SetupRepository, "get", lambda self: installation)
    monkeypatch.setattr(SystemRepository, "read_database", lambda self: DATABASE)
    app.dependency_overrides[get_db] = FakeSession

    def factory(role: str) -> TestClient:
        app.dependency_overrides[get_current_user] = lambda: actor(role, 1)
        return TestClient(app)

    yield factory
    app.dependency_overrides.clear()


@pytest.mark.parametrize("role", ["user", "moderator"])
def test_system_info_needs_system_read(client_as, role):
    response = client_as(role).get("/admin/system")
    assert response.status_code == 403
    assert response.json() == {"detail": "Missing permission: system:read"}


def test_admin_reads_the_details_of_the_installation(client_as, monkeypatch, tmp_path):
    monkeypatch.setattr(get_settings(), "aptum_data_dir", tmp_path)
    response = client_as("admin").get("/admin/system")
    assert response.status_code == 200
    body = response.json()
    assert body["installation_name"] == "Example CVs"
    assert datetime.fromisoformat(body["installed_at"]) == INSTALLED_AT
    assert body["api_version"] == app.version
    assert body["server"]["hostname"] and body["server"]["environment"] == "test"
    assert body["storage"]["path"] == str(tmp_path)
    assert 0 < body["storage"]["free_bytes"] <= body["storage"]["total_bytes"]
    assert body["database"] == DATABASE.model_dump()


def test_a_missing_data_directory_does_not_hide_the_rest(client_as):
    body = client_as("admin").get("/admin/system").json()
    assert body["storage"] is None
    assert body["database"]["name"] == "aptum"


def test_a_database_without_installation_row_has_no_name(client_as, monkeypatch):
    monkeypatch.setattr(SetupRepository, "get", lambda self: None)
    body = client_as("admin").get("/admin/system").json()
    assert body["installation_name"] is None and body["installed_at"] is None


@pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")
def test_database_details_come_from_the_open_connection():
    wipe()
    alembic("upgrade", "head")
    engine = sa.create_engine(URL)
    try:
        with Session(engine) as session:
            details = SystemRepository(session).read_database()
    finally:
        engine.dispose()
    assert (details.host, details.port, details.name) == (engine.url.host, engine.url.port, engine.url.database)
    assert details.migration and details.vector_version and details.size_bytes > 0
