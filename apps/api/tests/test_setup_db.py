"""The whole installation against a real, throwaway Postgres: from no database to a working login,
in one process. Skipped unless MIGRATION_TEST_DATABASE_URL is set (see tests/test_migrations.py)."""

import sys
from concurrent.futures import ThreadPoolExecutor

import pytest
import sqlalchemy as sa
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_migrations import URL, _run, alembic, roles_sync, wipe
from test_setup import INSTALL, code

from aptum_api.core.data_dir import CONNECTION_FILE, SETUP_CODE_FILE, data_path
from aptum_api.db.prepare import main as prepare
from aptum_api.main import app
from aptum_api.modules.auth.passwords import verify_password
from aptum_api.modules.auth.service import login_attempts
from aptum_api.modules.companies.models import Company, Industry
from aptum_api.modules.cv.pdf import render_cv_pdf
from aptum_api.modules.profile.models import Profile
from aptum_api.modules.setup import service
from aptum_api.modules.setup.state import installation_status
from aptum_api.modules.users.models import User

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")

ADMIN = {"email": "ana@example.com", "password": "a long password"}


@pytest.fixture
def client(not_installed):
    wipe()
    not_installed(APTUM_BUNDLED_DATABASE_URL=URL.replace("postgresql+psycopg", "postgres"))
    with TestClient(app) as client:
        yield client


@pytest.fixture
def engine():
    engine = sa.create_engine(URL)
    yield engine
    engine.dispose()


def post(client, path: str, body: dict, headers: dict | None = None):
    return client.post(path, json=body, headers=code() if headers is None else headers)


def sign_in(client, email: str, password: str) -> dict[str, str]:
    response = client.post("/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


def test_from_no_database_to_a_working_installation_without_a_restart(client, engine):
    status = client.get("/setup/status").json()
    assert status["state"] == "database_required" and status["bundled_database_available"] is True

    tested = post(client, "/setup/database/test", {"mode": "bundled"}).json()
    assert tested["ok"] and tested["vector_available"] and not tested["has_aptum_data"]
    assert tested["error"] is None and tested["warnings"] == [] and tested["postgres_version"][0].isdigit()
    with engine.connect() as conn:
        assert conn.scalar(sa.text("SELECT to_regclass('users')")) is None

    chosen = post(client, "/setup/database", {"mode": "bundled"})
    assert chosen.status_code == 200 and chosen.json()["state"] == "setup_required"
    assert client.get("/app-config").json() == {"detail": "Setup required"}

    setup_headers = code()
    installed = post(client, "/setup/install", {**INSTALL, "install_demo": True, "multi_accounts": True})
    assert installed.status_code == 201
    assert installed.json() == {
        "state": "installed", "database_from_env": False, "bundled_database_available": True, "version": None
    }  # fmt: skip
    assert not data_path(SETUP_CODE_FILE).exists()
    assert post(client, "/setup/install", INSTALL, setup_headers).status_code == 409
    assert client.get("/app-config").json() == {"installation_name": "Acme", "multi_accounts": True}

    admin = sign_in(client, " ANA@example.com ", ADMIN["password"])
    me = client.get("/users/me", headers=admin).json()
    assert me["role"] == "admin" and "user:create" in me["permissions"] and me["must_change_password"] is False
    own, sample = client.get("/profiles", headers=admin).json()
    assert own["is_default"] and sample["name"] == "Sample CV" and not sample["is_default"]
    mine = client.get("/profile/me", headers=admin).json()
    assert (mine["first_name"], mine["last_name"], mine["experiences"]) == ("Ana", "Torres", [])
    opened = client.get("/profile/me", headers={**admin, "X-Aptum-Profile": str(sample["id"])})
    assert opened.json()["first_name"] == "Alex" and opened.json()["experiences"]
    assert (opened.json()["based_in"], opened.json()["work_authorization_country"]) == ("PE", "PE")
    with Session(engine) as db:
        assert render_cv_pdf(db.get(Profile, sample["id"])).startswith(b"%PDF")
        assert db.query(User).count() == 1
        assert db.query(Company).filter(Company.industry_id.is_(None)).count() == 0
        assert db.query(Industry).filter(Industry.name == "Bankng").count() == 0
    assert client.delete(f"/profiles/{sample['id']}", headers=admin).status_code == 204

    created = post(
        client, "/admin/users", {"email": "leo@example.com", "role": "user", "password": "temporary password"}, admin
    )
    assert created.status_code == 201
    leo = sign_in(client, "leo@example.com", "temporary password")
    assert client.get("/profiles", headers=leo).json() == {"detail": "Password change required"}
    other = sign_in(client, "leo@example.com", "temporary password")
    change = {"current_password": "temporary password", "new_password": "chosen by leo"}
    assert post(client, "/users/me/password", change, leo).status_code == 204
    assert client.get("/users/me", headers=other).status_code == 401
    assert len(client.get("/profiles", headers=leo).json()) == 1
    assert post(client, "/admin/users", {**change, "email": "x@example.com", "role": "user", "password": "x" * 12}, leo).status_code == 403
    assert client.post("/auth/logout", headers=leo).status_code == 204
    assert client.get("/users/me", headers=leo).status_code == 401

    leo = sign_in(client, "leo@example.com", "chosen by leo")
    path = f"/admin/users/{created.json()['id']}/password"
    assert post(client, path, {"password": "temporary again"}, admin).status_code == 204
    assert client.get("/users/me", headers=leo).status_code == 401
    assert client.post("/users/me/sessions/revoke", headers=admin).status_code == 204
    assert client.get("/users/me", headers=admin).status_code == 401
    with engine.connect() as conn:
        audit = str(conn.execute(sa.text("SELECT action, changes FROM audit_logs")).all())
    assert "user.password_reset" in audit and "argon2" not in audit and "temporary" not in audit


def test_the_saved_connection_survives_a_restart(client, not_installed):
    post(client, "/setup/database", {"mode": "bundled"})
    post(client, "/setup/install", INSTALL)
    not_installed(APTUM_BUNDLED_DATABASE_URL="")
    installation_status.reset()
    prepare()
    assert client.get("/setup/status").json()["state"] == "installed"
    sign_in(client, **ADMIN)


def test_concurrent_installs_create_one_admin(client, engine, monkeypatch):
    post(client, "/setup/database", {"mode": "bundled"})

    class NoLock:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return None

    monkeypatch.setattr(service, "_setup_lock", NoLock())
    monkeypatch.setattr(service, "_prepare", lambda url: None)
    headers = code()
    bodies = [{**INSTALL, "admin": {**INSTALL["admin"], "email": f"a{i}@example.com"}} for i in range(5)]
    with ThreadPoolExecutor(5) as pool:
        codes = sorted(pool.map(lambda body: post(client, "/setup/install", body, headers).status_code, bodies))
    assert codes == [201, 409, 409, 409, 409]
    with engine.connect() as conn:
        assert conn.scalar(sa.text("SELECT count(*) FROM users")) == 1


def test_a_failed_install_leaves_nothing_behind(client, engine, monkeypatch):
    post(client, "/setup/database", {"mode": "bundled"})

    def fail(*args, **kwargs):
        raise RuntimeError("demo failed")

    monkeypatch.setattr(service, "write_cv", fail)
    with pytest.raises(RuntimeError):
        post(client, "/setup/install", {**INSTALL, "install_demo": True})
    with engine.connect() as conn:
        assert conn.scalar(sa.text("SELECT count(*) FROM users")) == 0
        assert conn.scalar(sa.text("SELECT count(*) FROM installation")) == 0
    assert client.get("/setup/status").json()["state"] == "setup_required"


def test_a_database_that_already_has_users_ends_installed_with_no_new_admin(client, engine):
    alembic("upgrade", "head")
    roles_sync()
    with engine.begin() as conn:
        conn.execute(sa.text(
            "INSERT INTO users (email, is_active, role_id) SELECT 'old@example.com', true, id FROM roles WHERE name = 'admin'"
        ))
    tested = post(client, "/setup/database/test", {"mode": "external", "url": URL}).json()
    assert tested["ok"] and tested["has_aptum_data"] and len(tested["warnings"]) == 2
    assert post(client, "/setup/database", {"mode": "external", "url": URL}).json()["state"] == "installed"
    assert post(client, "/setup/install", INSTALL).status_code == 409
    assert client.get("/app-config").json() == {"installation_name": "Aptum", "multi_accounts": False}

    for _ in range(login_attempts.limit + 1):
        blocked = client.post("/auth/login", json={"email": "old@example.com", "password": "a new password"})
    assert blocked.status_code == 429
    output = _run(
        sys.executable, "-m", "aptum_api.modules.users.cli", "set-password", "--email", "Old@example.com",
        stdin="a new password\n",
    )  # fmt: skip
    assert "a new password" not in output
    admin = sign_in(client, "old@example.com", "a new password")
    assert "user:reset_password" in client.get("/users/me", headers=admin).json()["permissions"]
    with Session(engine) as db:
        assert verify_password(db.query(User).one().password_hash, "a new password")


def test_databases_of_other_applications_and_versions_are_refused(client, engine):
    with engine.begin() as conn:
        conn.execute(sa.text("CREATE TABLE users (id int)"))
    body = {"mode": "bundled"}
    assert "another application" in post(client, "/setup/database/test", body).json()["error"]
    with engine.begin() as conn:
        conn.execute(sa.text("CREATE TABLE alembic_version (version_num varchar(32))"))
        conn.execute(sa.text("INSERT INTO alembic_version VALUES ('9999')"))
    assert "newer version" in post(client, "/setup/database/test", body).json()["error"]
    assert post(client, "/setup/database", body).status_code == 400
    assert not data_path(CONNECTION_FILE).exists()


@pytest.mark.parametrize(
    ("change", "error"),
    [
        ({"password": "s3cret"}, "The user or the password is not correct"),
        ({"database": "s3cret"}, "The database does not exist"),
        ({"username": "s3cret"}, "The user or the password is not correct"),
    ],
)
def test_real_connection_errors_are_explained(client, change, error):
    url = sa.make_url(URL).set(**change).render_as_string(hide_password=False)
    response = post(client, "/setup/database/test", {"mode": "external", "url": url})
    assert response.json()["error"] == error and "s3cret" not in response.text


def test_a_database_from_the_environment_skips_the_database_step(client, not_installed):
    not_installed(DATABASE_URL=URL)
    status = client.get("/setup/status").json()
    assert status["state"] == "setup_required" and status["database_from_env"] is True
    assert post(client, "/setup/database", {"mode": "bundled"}).status_code == 409
    assert post(client, "/setup/install", INSTALL).status_code == 201
    sign_in(client, **ADMIN)
