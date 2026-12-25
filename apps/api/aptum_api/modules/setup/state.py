"""Whether this installation is finished, and the gate that keeps the rest of the API closed until then."""

import logging
from enum import StrEnum

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from aptum_api.core.exceptions import UnavailableError
from aptum_api.db.connection import SavedConnectionError
from aptum_api.db.session import DatabaseNotConfiguredError, SessionLocal
from aptum_api.db.url import InvalidDatabaseUrlError
from aptum_api.modules.setup.repository import SetupRepository

logger = logging.getLogger(__name__)


class SetupState(StrEnum):
    database_required = "database_required"
    setup_required = "setup_required"
    installed = "installed"


class InstallationStatus:
    """Installed is final, so it is remembered. Until then every check asks the database."""

    def __init__(self) -> None:
        self._installed = False

    def read(self) -> SetupState:
        """503 when a configured database does not answer: it may hold an installation, so the setup
        must not start over."""
        if self._installed:
            return SetupState.installed
        try:
            with SessionLocal() as db:
                self._installed = SetupRepository(db).is_installed()
        except DatabaseNotConfiguredError:
            return SetupState.database_required
        except (SQLAlchemyError, SavedConnectionError, InvalidDatabaseUrlError) as exc:
            logger.error("The configured database is unavailable: %s", type(exc).__name__)
            raise UnavailableError("Database unavailable") from None
        return SetupState.installed if self._installed else SetupState.setup_required

    def read_live(self) -> SetupState:
        """Like `read`, but an installed database must also answer now: the web waits on this to recover
        from an outage."""
        if self._installed:
            try:
                with SessionLocal() as db:
                    db.execute(text("SELECT 1"))
            except (DatabaseNotConfiguredError, SQLAlchemyError, SavedConnectionError, InvalidDatabaseUrlError) as exc:
                logger.error("The installed database is unavailable: %s", type(exc).__name__)
                raise UnavailableError("Database unavailable") from None
        return self.read()

    def is_installed(self) -> bool:
        return self.read() is SetupState.installed

    def mark_installed(self) -> None:
        self._installed = True

    def reset(self) -> None:
        self._installed = False


installation_status = InstallationStatus()


def _always_open(path: str) -> bool:
    return path == "/health" or path.startswith("/setup/")


class SetupGate:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and not _always_open(scope["path"]):
            try:
                detail = None if await run_in_threadpool(installation_status.is_installed) else "Setup required"
            except UnavailableError as exc:
                detail = exc.detail
            if detail is not None:
                await JSONResponse({"detail": detail}, status_code=503)(scope, receive, send)
                return
        await self.app(scope, receive, send)
