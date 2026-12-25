"""Install mode without a database: the gate, the setup code, the connection URL and its errors."""

import stat
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from aptum_api.core.attempts import AttemptLimiter
from aptum_api.core.config import get_settings
from aptum_api.core.data_dir import CONNECTION_FILE, SETUP_CODE_FILE, data_path
from aptum_api.core.exceptions import TooManyAttemptsError
from aptum_api.db.connection import (
    SavedConnectionError,
    bundled_database_url,
    current_database_url,
    save_connection,
)
from aptum_api.db.url import InvalidDatabaseUrlError, normalize_database_url
from aptum_api.main import app
from aptum_api.modules.setup.code import announce_setup_code, setup_attempts, setup_code
from aptum_api.modules.setup.database_check import explain_connection_error
from aptum_api.modules.setup.state import installation_status

UNREACHABLE = "postgresql://aptum:s3cret@127.0.0.1:1/aptum"


@pytest.fixture
def client(not_installed):
    return TestClient(app)


def code() -> dict[str, str]:
    return {"X-Aptum-Setup-Code": setup_code()}


def test_the_api_starts_with_no_database_and_only_opens_the_setup(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/setup/status").json() == {
        "state": "database_required",
        "database_from_env": False,
        "bundled_database_available": False,
        "version": app.version,
    }
    for method, path in (("GET", "/app-config"), ("POST", "/auth/login"), ("GET", "/users/me"), ("GET", "/unknown")):
        response = client.request(method, path)
        assert response.status_code == 503 and response.json() == {"detail": "Setup required"}


def test_status_once_installed_hides_the_version(client, monkeypatch):
    monkeypatch.setattr("aptum_api.modules.setup.state.SessionLocal", MagicMock())
    installation_status.mark_installed()
    body = client.get("/setup/status").json()
    assert body["state"] == "installed" and body["version"] is None


def test_status_reports_an_outage_after_the_installation(not_installed):
    not_installed(DATABASE_URL=UNREACHABLE)
    installation_status.mark_installed()
    response = TestClient(app).get("/setup/status")
    assert response.status_code == 503 and response.json() == {"detail": "Database unavailable"}


@pytest.mark.parametrize("path", ["verify-code", "database/test", "database", "install"])
def test_setup_is_closed_once_installed_even_with_a_wrong_code(client, path):
    installation_status.mark_installed()
    response = client.post(f"/setup/{path}", headers={"X-Aptum-Setup-Code": "wrong"})
    assert response.status_code == 409 and response.json() == {"detail": "Already installed"}


def test_a_configured_database_that_does_not_answer_never_reopens_the_setup(not_installed):
    not_installed(DATABASE_URL=UNREACHABLE)
    client = TestClient(app)
    for path in ("/setup/status", "/users/me"):
        response = client.get(path)
        assert response.status_code == 503 and response.json() == {"detail": "Database unavailable"}
    assert client.post("/setup/verify-code", headers=code()).status_code == 503
    assert client.get("/health").status_code == 200


def test_a_damaged_saved_connection_is_not_a_new_installation(client):
    save_connection(UNREACHABLE)
    data_path(CONNECTION_FILE).write_text("{")
    with pytest.raises(SavedConnectionError):
        current_database_url()
    assert client.get("/setup/status").status_code == 503


def test_the_generated_code_is_kept_private_and_announced(client, caplog):
    with client, caplog.at_level("WARNING"):
        pass
    file = data_path(SETUP_CODE_FILE)
    assert file.read_text() == setup_code() and stat.S_IMODE(file.stat().st_mode) == 0o600
    assert client.post("/setup/verify-code", headers=code()).status_code == 204
    assert client.post("/setup/verify-code", headers={"X-Aptum-Setup-Code": f" {setup_code().lower()} "}).status_code == 204


@pytest.mark.parametrize("headers", [{}, {"X-Aptum-Setup-Code": "wrong"}, {"X-Aptum-Setup-Code": ""}])
def test_every_setup_write_needs_the_code_before_reading_the_body(client, headers):
    for path in ("verify-code", "database/test", "database", "install"):
        response = client.post(f"/setup/{path}", headers=headers, json={})
        assert response.status_code == 403 and response.json() == {"detail": "Invalid setup code"}


def test_the_code_from_the_environment_wins_and_is_not_written(not_installed):
    not_installed(APTUM_SETUP_CODE="chosen-by-me")
    assert setup_code() == "chosen-by-me" and not data_path(SETUP_CODE_FILE).exists()


def test_the_generated_code_has_its_own_line_in_the_log(not_installed, caplog):
    announce_setup_code()
    assert setup_code() in [line.strip() for line in caplog.text.splitlines()]


def test_a_code_from_the_environment_is_not_logged(not_installed, caplog):
    not_installed(APTUM_SETUP_CODE="chosen-by-me")
    announce_setup_code()
    assert "APTUM_SETUP_CODE" in caplog.text and "chosen-by-me" not in caplog.text


def test_a_read_only_data_directory_still_gives_one_code(not_installed, tmp_path):
    (tmp_path / "file").write_text("")
    not_installed(APTUM_DATA_DIR=str(tmp_path / "file" / "data"))
    assert setup_code() == setup_code()


def test_repeated_wrong_codes_are_blocked(client):
    for _ in range(setup_attempts.limit):
        assert client.post("/setup/verify-code", headers={"X-Aptum-Setup-Code": "wrong"}).status_code == 403
    response = client.post("/setup/verify-code", headers=code())
    assert response.status_code == 429 and int(response.headers["Retry-After"]) > 0


def test_right_codes_do_not_use_up_attempts(client):
    for _ in range(setup_attempts.limit + 5):
        assert client.post("/setup/verify-code", headers=code()).status_code == 204


def test_the_limiter_window_slides_and_forgets_the_oldest_keys():
    now = [0.0]
    limiter = AttemptLimiter(2, 60, max_keys=2, clock=lambda: now[0])
    limiter.acquire("a")
    now[0] = 30
    limiter.acquire("a")
    with pytest.raises(TooManyAttemptsError) as blocked:
        limiter.acquire("a")
    assert blocked.value.headers == {"Retry-After": "30"}
    now[0] = 60
    limiter.acquire("a")
    limiter.acquire("b")
    limiter.acquire("c")
    assert len(limiter._attempts) == 2


@pytest.mark.parametrize("scheme", ["postgres", "postgresql", "postgresql+psycopg"])
def test_urls_are_converted_to_the_driver_in_use(scheme):
    url = normalize_database_url(f"  {scheme}://user:p%40ss%25@db:5432/aptum?sslmode=require ")
    assert url == "postgresql+psycopg://user:p%40ss%25@db:5432/aptum?sslmode=require"


@pytest.mark.parametrize("url", ["mysql://u:s3cret@db/x", "s3cret", "", "postgresql://u:s3cret@db:port/x"])
def test_other_urls_are_refused_without_repeating_them(url):
    with pytest.raises(InvalidDatabaseUrlError) as error:
        normalize_database_url(url)
    assert "s3cret" not in str(error.value)


def test_the_environment_wins_over_the_saved_connection(not_installed):
    save_connection("postgresql+psycopg://saved/aptum")
    assert stat.S_IMODE(data_path(CONNECTION_FILE).stat().st_mode) == 0o600
    assert current_database_url() == "postgresql+psycopg://saved/aptum"
    not_installed(DATABASE_URL="postgres://env/aptum")
    assert current_database_url() == "postgresql+psycopg://env/aptum"


def test_the_bundled_database_can_come_from_a_file(not_installed, tmp_path):
    file = tmp_path / "url"
    not_installed(APTUM_BUNDLED_DATABASE_URL_FILE=str(file))
    assert bundled_database_url() is None
    file.write_text("postgresql://bundled/aptum\n")
    assert bundled_database_url() == "postgresql+psycopg://bundled/aptum"


def test_a_failed_connection_is_a_result_with_no_secrets(client):
    response = client.post("/setup/database/test", headers=code(), json={"mode": "external", "url": UNREACHABLE})
    assert response.status_code == 200
    body = response.json()
    assert body == {
        "ok": False,
        "postgres_version": None,
        "vector_available": False,
        "has_aptum_data": False,
        "error": "Nothing is listening on that host and port",
        "warnings": body["warnings"],
    }
    assert len(body["warnings"]) == 1 and "localhost" in body["warnings"][0]
    assert "s3cret" not in response.text and "aptum:" not in response.text


@pytest.mark.parametrize(
    "url", ["mysql://u:s3cret@db/x", "postgresql://u:s3cret@127.0.0.1:1/x?schema=s3cret", "postgresql://u:s3cret@127.0.0.1:1/x?connect_timeout=s3cret"]
)
def test_unusable_urls_are_failed_tests_too(client, url):
    response = client.post("/setup/database/test", headers=code(), json={"mode": "external", "url": url})
    assert response.status_code == 200 and response.json()["ok"] is False and response.json()["error"]
    assert "s3cret" not in response.text


def test_choosing_a_database_that_fails_is_400_and_saves_nothing(client):
    for body in ({"mode": "external", "url": UNREACHABLE}, {"mode": "bundled"}):
        response = client.post("/setup/database", headers=code(), json=body)
        assert response.status_code == 400 and response.json()["detail"]
    assert not data_path(CONNECTION_FILE).exists()
    assert client.post("/setup/database", headers=code(), json={"mode": "external"}).status_code == 422


def test_installing_needs_a_database_first(client):
    response = client.post("/setup/install", headers=code(), json=INSTALL)
    assert response.status_code == 409 and response.json() == {"detail": "Database required"}


INSTALL = {
    "installation_name": "Acme",
    "admin": {"first_name": "Ana", "last_name": "Torres", "email": "ana@example.com", "password": "a long password"},
    "install_demo": False,
    "multi_accounts": False,
}


@pytest.mark.parametrize(
    ("message", "expected"),
    [
        ('FATAL:  password authentication failed for user "bob"', "The user or the password is not correct"),
        ('FATAL:  database "shop" does not exist', "The database does not exist"),
        ("failed to resolve host 'db.internal': nodename nor servname", "The host was not found"),
        ("connection timeout expired", "The server did not answer in time"),
        (
            '"::1" failed: Connection refused; "127.0.0.1" failed: FATAL: database "shop" does not exist',
            "The database does not exist",
        ),
        ("something with bob:pw@db.internal", "The connection failed; check the host, port, database, user and password"),
    ],
)
def test_driver_messages_are_translated_never_copied(message, expected):
    assert explain_connection_error(OperationalError("connect", {}, Exception(message))) == expected


def test_settings_do_not_need_a_database(not_installed):
    assert get_settings().database_url == ""
