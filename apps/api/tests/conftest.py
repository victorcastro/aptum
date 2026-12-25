import os
import sys
from io import BytesIO
from pathlib import Path

os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = "postgresql+psycopg://test:test@localhost:1/test"
os.environ["APTUM_DATA_DIR"] = "/nonexistent/aptum-tests"
for name in ("APTUM_BUNDLED_DATABASE_URL", "APTUM_BUNDLED_DATABASE_URL_FILE", "APTUM_SETUP_CODE"):
    os.environ[name] = ""
sys.path.insert(0, str(Path(__file__).parent))

import pytest
from pypdf import PdfReader

from aptum_api.core.config import get_settings
from aptum_api.db.session import reset_engine
from aptum_api.modules.auth.service import login_attempts, password_change_attempts
from aptum_api.modules.setup import code
from aptum_api.modules.setup.code import setup_attempts
from aptum_api.modules.setup.state import installation_status


@pytest.fixture(autouse=True)
def installed():
    """Most tests run on a finished installation; the setup ones call `installation_status.reset()`."""
    installation_status.mark_installed()
    login_attempts.clear()
    password_change_attempts.clear()
    setup_attempts.clear()


@pytest.fixture
def not_installed(monkeypatch, tmp_path):
    """The API as it starts for the first time: no DATABASE_URL and an empty data directory. Returns a
    function that sets other environment variables."""

    def configure(**variables: str) -> None:
        for name, value in variables.items():
            monkeypatch.setenv(name, value)
        get_settings.cache_clear()
        reset_engine()

    def forget() -> None:
        reset_engine()
        get_settings.cache_clear()
        installation_status.reset()
        code._in_memory = None

    forget()
    configure(DATABASE_URL="", APTUM_DATA_DIR=str(tmp_path / "data"))
    yield configure
    monkeypatch.undo()
    forget()


def pdf_text(pdf: bytes) -> str:
    return "\n".join(page.extract_text() for page in PdfReader(BytesIO(pdf)).pages)
