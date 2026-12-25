"""Files the API keeps between restarts (`APTUM_DATA_DIR`): the connection chosen in the installer
and the generated setup code. Both are secrets, so they are only readable by the API's user."""

import os
import tempfile
from pathlib import Path

from aptum_api.core.config import get_settings

CONNECTION_FILE = "database.json"
SETUP_CODE_FILE = "setup-code"


def data_path(name: str) -> Path:
    return get_settings().aptum_data_dir / name


def write_private(name: str, content: str) -> None:
    """Atomic, mode 0600. OSError when the directory cannot be written."""
    path = data_path(name)
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(dir=path.parent, prefix=f".{name}-")
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as file:
            file.write(content)
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, path)
    except BaseException:
        Path(temporary).unlink(missing_ok=True)
        raise


def read_private(name: str) -> str | None:
    """None only when the file does not exist: any other failure must not look like a new installation."""
    try:
        return data_path(name).read_text(encoding="utf-8")
    except FileNotFoundError:
        return None


def delete_private(name: str) -> None:
    data_path(name).unlink(missing_ok=True)
