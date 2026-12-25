"""Migrations and roles sync from Python, for the container start and the installer.

    python -m aptum_api.db.prepare

With no database configured it does nothing: the API starts in install mode. If anything fails the
command does too, and the container does not start.
"""

import logging
import time
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import pool, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from aptum_api.core.config import get_settings
from aptum_api.core.logging_config import configure_logging
from aptum_api.db.connection import SavedConnectionError, current_database_url
from aptum_api.db.session import build_engine
from aptum_api.db.url import InvalidDatabaseUrlError
from aptum_api.modules.roles.sync import sync

logger = logging.getLogger(__name__)

MIGRATIONS = Path(__file__).parent / "migrations"
_LOCK_KEY = 0x41505455_4D494752
_START_ATTEMPTS = 30


def alembic_config(url: str) -> Config:
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS).replace("%", "%%"))
    config.attributes["database_url"] = url
    return config


def known_revisions() -> set[str]:
    """From the file names, for example `0001_v0_1_0_initial_schema.py`."""
    return {path.name.partition("_")[0] for path in (MIGRATIONS / "versions").glob("*.py")}


def prepare_database(url: str) -> None:
    """Migrate to head and sync the roles. Safe to run again, and from several processes at once."""
    engine = build_engine(url, poolclass=pool.NullPool)
    try:
        with engine.begin() as lock:
            lock.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": _LOCK_KEY})
            command.upgrade(alembic_config(url), "head")
            with Session(engine, autoflush=False) as db:
                for line in sync(db):
                    logger.info("roles sync: %s", line)
    finally:
        engine.dispose()


def _wait_for(url: str) -> None:
    engine = build_engine(url, poolclass=pool.NullPool, connect_args={"connect_timeout": 5})
    for attempt in range(1, _START_ATTEMPTS + 1):
        try:
            with engine.connect():
                return
        except OperationalError:
            if attempt == _START_ATTEMPTS:
                raise SystemExit("The database does not answer; check the connection and its credentials") from None
            logger.warning("Waiting for the database (%s/%s)", attempt, _START_ATTEMPTS)
            time.sleep(1)


def main() -> None:
    configure_logging(get_settings().log_level)
    try:
        url = current_database_url()
    except (InvalidDatabaseUrlError, SavedConnectionError) as exc:
        raise SystemExit(str(exc)) from None
    if url is None:
        logger.info("No database configured: starting in install mode")
        return
    _wait_for(url)
    prepare_database(url)
    logger.info("Database ready")


if __name__ == "__main__":
    main()
