"""Which database the API uses, and the connection URLs it accepts."""

import stat

import pytest

from aptum_api.core.data_dir import CONNECTION_FILE, data_path
from aptum_api.db.connection import (
    bundled_database_url,
    current_database_url,
    save_connection,
)
from aptum_api.db.url import InvalidDatabaseUrlError, normalize_database_url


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
