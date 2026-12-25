from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_db
from aptum_api.modules.setup import service
from aptum_api.modules.setup.code import check_setup_code
from aptum_api.modules.setup.schemas import (
    AppConfigRead,
    DatabaseChoice,
    DatabaseTestRead,
    InstallRequest,
    SetupStatusRead,
)

SETUP_CODE_HEADER = "X-Aptum-Setup-Code"

router = APIRouter(tags=["setup"])


def require_setup_code(code: str | None = Header(default=None, alias=SETUP_CODE_HEADER)) -> None:
    service.ensure_not_installed()
    check_setup_code(code)


@router.get("/app-config", response_model=AppConfigRead)
def app_config(db: Session = Depends(get_db)) -> AppConfigRead:
    """Public settings of this installation. 503 until installed."""
    return service.read_app_config(db)


@router.get("/setup/status", response_model=SetupStatusRead)
def setup_status() -> SetupStatusRead:
    """Public, in every state. 503 `Database unavailable` when one is configured but does not answer."""
    return service.read_status()


@router.post(
    "/setup/verify-code", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_setup_code)]
)
def verify_setup_code() -> None:
    """403 `Invalid setup code`; 409 `Already installed`; 429 after repeated failures."""


@router.post("/setup/database/test", response_model=DatabaseTestRead, dependencies=[Depends(require_setup_code)])
def test_database(data: DatabaseChoice) -> DatabaseTestRead:
    """Tries the connection and changes nothing. A failed connection is `ok: false`, not an HTTP error.

    403 `Invalid setup code`; 409 `Already installed`; 429 after repeated failures."""
    return service.check_choice(data)


@router.post("/setup/database", response_model=SetupStatusRead, dependencies=[Depends(require_setup_code)])
def use_database(data: DatabaseChoice) -> SetupStatusRead:
    """Tests, migrates and saves the connection, and starts using it without a restart. A database
    that already has users ends in `installed`.

    400 the test failed or the database could not be prepared; 403 `Invalid setup code`; 409 `Already
    installed`, or the database comes from DATABASE_URL; 429 after repeated failures."""
    return service.use_database(data)


@router.post(
    "/setup/install",
    response_model=SetupStatusRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_setup_code)],
)
def install(data: InstallRequest) -> SetupStatusRead:
    """Creates the administrator, the settings and, if asked, a sample CV in an extra profile. Closes
    the setup for good.

    403 `Invalid setup code`; 409 `Already installed`, or no database chosen yet; 429 after repeated
    failures."""
    return service.install(data)
