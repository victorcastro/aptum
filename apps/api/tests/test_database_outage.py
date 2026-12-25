import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from aptum_api.core.exceptions import register_exception_handlers


class DriverError(Exception):
    def __init__(self, sqlstate: str | None) -> None:
        super().__init__("connection to host db.internal failed")
        self.sqlstate = sqlstate


def client_failing_with(sqlstate: str | None) -> TestClient:
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/")
    def fail() -> None:
        raise OperationalError("SELECT 1", {}, DriverError(sqlstate))

    return TestClient(app, raise_server_exceptions=False)


@pytest.mark.parametrize("sqlstate", [None, "08006", "57P01", "57P03"])
def test_unreachable_database_is_503_without_details(sqlstate):
    response = client_failing_with(sqlstate).get("/")
    assert response.status_code == 503
    assert response.json() == {"detail": "Database unavailable"}


def test_other_operational_errors_stay_500():
    assert client_failing_with("55P03").get("/").status_code == 500
