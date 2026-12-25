from threading import Lock

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from aptum_api.db.connection import current_database_url


class DatabaseNotConfiguredError(RuntimeError):
    def __init__(self) -> None:
        super().__init__("No database configured: set DATABASE_URL or finish the web setup")


_lock = Lock()
_engine: Engine | None = None


def build_engine(url: str, **options) -> Engine:
    return create_engine(url, hide_parameters=True, **options)


def get_engine() -> Engine:
    """Created on first use, so the API can start before there is a database."""
    global _engine
    with _lock:
        if _engine is None:
            url = current_database_url()
            if url is None:
                raise DatabaseNotConfiguredError
            _engine = build_engine(url, pool_pre_ping=True)
        return _engine


def reset_engine() -> None:
    """The next session uses whatever connection is configured by then."""
    global _engine
    with _lock:
        engine, _engine = _engine, None
    if engine is not None:
        engine.dispose()


def SessionLocal() -> Session:
    return Session(bind=get_engine(), autoflush=False)
