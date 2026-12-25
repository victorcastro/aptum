"""Which database the API uses: `DATABASE_URL`, else the one saved by the installer, else none."""

import json

from aptum_api.core.config import get_settings
from aptum_api.core.data_dir import CONNECTION_FILE, read_private, write_private
from aptum_api.db.url import InvalidDatabaseUrlError, normalize_database_url


class SavedConnectionError(RuntimeError):
    """The saved connection exists but cannot be used. Never treated as "no database"."""


def database_from_env() -> bool:
    return bool(get_settings().database_url.strip())


def save_connection(url: str) -> None:
    write_private(CONNECTION_FILE, json.dumps({"url": url}))


def _saved_url() -> str | None:
    try:
        content = read_private(CONNECTION_FILE)
        return None if content is None else normalize_database_url(json.loads(content)["url"])
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        raise SavedConnectionError(f"The saved connection ({CONNECTION_FILE}) cannot be read") from None


def current_database_url() -> str | None:
    if database_from_env():
        return normalize_database_url(get_settings().database_url)
    return _saved_url()


def bundled_database_url() -> str | None:
    """The integrated Postgres. Read every time: its file may appear after the API starts."""
    settings = get_settings()
    value = settings.aptum_bundled_database_url.strip()
    if not value and settings.aptum_bundled_database_url_file:
        try:
            with open(settings.aptum_bundled_database_url_file, encoding="utf-8") as file:
                value = file.read().strip()
        except OSError:
            return None
    try:
        return normalize_database_url(value) if value else None
    except InvalidDatabaseUrlError:
        return None
