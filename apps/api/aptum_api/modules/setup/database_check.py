"""Try a connection for the installer. Everything reported is written here: a driver message may
carry the host, the user or the whole URL."""

import logging

import psycopg
from sqlalchemy import Connection, pool, text
from sqlalchemy.exc import SQLAlchemyError

from aptum_api.db.prepare import known_revisions
from aptum_api.db.session import build_engine
from aptum_api.db.url import is_local
from aptum_api.modules.setup.schemas import DatabaseTestRead

logger = logging.getLogger(__name__)

CONNECT_TIMEOUT_SECONDS = 5

LOCAL_WARNING = (
    "localhost is the Aptum container itself, not your computer. For a database on the host machine use "
    "host.docker.internal or its network address"
)
EXTENSION_WARNING = (
    "This user may not be allowed to enable pgvector. If the next step fails, ask an administrator to run "
    "CREATE EXTENSION vector in this database"
)
EXISTING_DATA_WARNING = "This database already contains Aptum: its accounts are kept and no administrator is created"

_CONNECTION_ERRORS = (
    (("password authentication failed", "no password supplied", "sasl"), "The user or the password is not correct"),
    (("resolve", "translate host", "name or service", "nodename", "getaddrinfo"), "The host was not found"),
    (("pg_hba", "ssl", "encryption", "certificate"),
     "The server refused the connection; it may require SSL (add ?sslmode=require to the URL)"),
    (("too many",), "The server has no free connections"),
    (("role", "does not exist"), "The user or the password is not correct"),
    (("database", "does not exist"), "The database does not exist"),
    (("invalid connection option", "invalid dsn"), "The connection URL has an option PostgreSQL does not accept"),
    (("connection refused",), "Nothing is listening on that host and port"),
    (("timeout", "timed out"), "The server did not answer in time"),
)  # fmt: skip
_ALL_NEEDED = {"does not exist"}


def _matches(message: str, needles: tuple[str, ...]) -> bool:
    if _ALL_NEEDED & set(needles):
        return all(needle in message for needle in needles)
    return any(needle in message for needle in needles)


def explain_connection_error(exc: Exception) -> str:
    message = str(getattr(exc, "orig", None) or exc).lower()
    for needles, explanation in _CONNECTION_ERRORS:
        if _matches(message, needles):
            return explanation
    return "The connection failed; check the host, port, database, user and password"


def _inspect(conn: Connection) -> dict:
    row = conn.execute(text(
        "SELECT current_setting('server_version') AS version, "
        "EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') AS vector_enabled, "
        "EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') AS vector_installed, "
        "(SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superuser, "
        "EXISTS (SELECT 1 FROM pg_available_extension_versions WHERE name = 'vector' AND trusted) "
        "AND has_database_privilege(current_database(), 'CREATE') AS may_enable, "
        "coalesce(has_schema_privilege(current_schema(), 'CREATE'), false) AS can_create, "
        "pg_is_in_recovery() AS read_only, "
        "to_regclass('alembic_version') IS NOT NULL AS versioned, "
        "to_regclass('users') IS NOT NULL AS has_users_table"
    )).one()
    result = {
        "ok": False,
        "postgres_version": row.version.split()[0],
        "vector_available": row.vector_enabled or row.vector_installed,
        "has_aptum_data": False,
        "error": None,
        "warnings": [],
    }
    if row.versioned:
        revisions = set(conn.scalars(text("SELECT version_num FROM alembic_version")))
        if not revisions <= known_revisions():
            return {**result, "error": "This database belongs to a newer version of Aptum or to another application"}
        result["has_aptum_data"] = row.has_users_table and bool(conn.scalar(text("SELECT EXISTS (SELECT 1 FROM users)")))
    elif row.has_users_table:
        return {**result, "error": "This database belongs to another application; use an empty one"}
    if row.read_only:
        return {**result, "error": "This server is a read-only replica"}
    if not row.can_create:
        return {**result, "error": "This user cannot create tables in the database"}
    if not result["vector_available"]:
        return {**result, "error": "The server does not have the pgvector extension"}
    if not (row.vector_enabled or row.superuser or row.may_enable):
        result["warnings"].append(EXTENSION_WARNING)
    if result["has_aptum_data"]:
        result["warnings"].append(EXISTING_DATA_WARNING)
    return {**result, "ok": True}


def failed_test(error: str, warnings: list[str] | None = None) -> DatabaseTestRead:
    return DatabaseTestRead(
        ok=False, postgres_version=None, vector_available=False, has_aptum_data=False, error=error, warnings=warnings or []
    )


def check_database(url: str) -> DatabaseTestRead:
    warnings = [LOCAL_WARNING] if is_local(url) else []
    engine = None
    try:
        engine = build_engine(
            url, poolclass=pool.NullPool, connect_args={"connect_timeout": CONNECT_TIMEOUT_SECONDS}
        )
        with engine.connect() as conn:
            result = _inspect(conn)
    except (SQLAlchemyError, psycopg.Error, OSError, ValueError, TypeError) as exc:
        logger.warning("Database test failed: %s", type(getattr(exc, "orig", None) or exc).__name__)
        inspected = isinstance(exc, SQLAlchemyError) and getattr(exc, "statement", None)
        error = "The connection works, but the database could not be inspected" if inspected else explain_connection_error(exc)
        return failed_test(error, warnings)
    finally:
        if engine is not None:
            engine.dispose()
    return DatabaseTestRead(**{**result, "warnings": warnings + result["warnings"]})
