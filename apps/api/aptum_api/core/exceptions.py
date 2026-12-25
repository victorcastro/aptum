import logging

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError

logger = logging.getLogger(__name__)

CONNECTION_SQLSTATES = ("08", "57P")


class AptumError(Exception):
    status_code = status.HTTP_400_BAD_REQUEST

    def __init__(self, detail: str, headers: dict[str, str] | None = None) -> None:
        super().__init__(detail)
        self.detail = detail
        self.headers = headers


class NotFoundError(AptumError):
    status_code = status.HTTP_404_NOT_FOUND


class ForbiddenError(AptumError):
    status_code = status.HTTP_403_FORBIDDEN


class ConflictError(AptumError):
    status_code = status.HTTP_409_CONFLICT


class UnauthorizedError(AptumError):
    status_code = status.HTTP_401_UNAUTHORIZED


class UnavailableError(AptumError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE


class TooManyAttemptsError(AptumError):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS

    def __init__(self, retry_after: int) -> None:
        super().__init__("Too many attempts; try again later", {"Retry-After": str(retry_after)})


async def _aptum_error_handler(request: Request, exc: AptumError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail}, headers=exc.headers)


def is_connection_failure(exc: OperationalError) -> bool:
    """Whether the database could not be reached, as opposed to failing one statement (e.g. a lock timeout)."""
    sqlstate = getattr(exc.orig, "sqlstate", None)
    return sqlstate is None or sqlstate.startswith(CONNECTION_SQLSTATES)


async def _operational_error_handler(request: Request, exc: OperationalError) -> JSONResponse:
    if not is_connection_failure(exc):
        raise exc
    logger.error("Database unavailable: %s %s", request.method, request.url.path)
    return await _aptum_error_handler(request, UnavailableError("Database unavailable"))


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AptumError, _aptum_error_handler)
    app.add_exception_handler(OperationalError, _operational_error_handler)
