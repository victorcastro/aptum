from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError

DRIVER = "postgresql+psycopg"
_ACCEPTED = {"postgres", "postgresql", DRIVER}
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class InvalidDatabaseUrlError(ValueError):
    """The message never repeats the URL: it holds a password."""


def normalize_database_url(value: str) -> str:
    """`postgres://` and `postgresql://` become `postgresql+psycopg://`, the driver the API uses."""
    try:
        url = make_url(value.strip())
    except (ArgumentError, ValueError):
        raise InvalidDatabaseUrlError("The connection URL is not valid") from None
    if url.drivername not in _ACCEPTED:
        raise InvalidDatabaseUrlError("The connection URL must start with postgresql://")
    return url.set(drivername=DRIVER).render_as_string(hide_password=False)


def _hosts(url: URL) -> set[str]:
    query_host = url.query.get("host", ())
    hosts = {query_host} if isinstance(query_host, str) else set(query_host)
    return {host.lower() for host in (*hosts, url.host) if host}


def is_local(url: str) -> bool:
    return bool(_hosts(make_url(url)) & _LOCAL_HOSTS)
