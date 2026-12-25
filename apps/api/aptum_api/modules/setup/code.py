"""The setup code proves that whoever runs the web setup can read the server's logs."""

import logging
import secrets
from threading import Lock

from aptum_api.core.attempts import AttemptLimiter
from aptum_api.core.config import get_settings
from aptum_api.core.data_dir import (
    SETUP_CODE_FILE,
    delete_private,
    read_private,
    write_private,
)
from aptum_api.core.exceptions import ForbiddenError

logger = logging.getLogger(__name__)

_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
_KEY = "setup"
_BANNER_WIDTH = 60

setup_attempts = AttemptLimiter(limit=10, window_seconds=5 * 60)

_lock = Lock()
_in_memory: str | None = None


def _generate() -> str:
    return "-".join("".join(secrets.choice(_ALPHABET) for _ in range(4)) for _ in range(4))


def setup_code() -> str:
    """`APTUM_SETUP_CODE`, else one generated once and kept in the data directory."""
    global _in_memory
    configured = get_settings().aptum_setup_code.strip()
    if configured:
        return configured
    with _lock:
        if _in_memory is not None:
            return _in_memory
        try:
            code = (read_private(SETUP_CODE_FILE) or "").strip()
            if not code:
                code = _generate()
                write_private(SETUP_CODE_FILE, code)
        except (OSError, ValueError):
            logger.warning("APTUM_DATA_DIR is not writable: the setup code changes on restart")
            code = _generate()
        _in_memory = code
        return code


def _banner(*lines: str) -> str:
    rule = "=" * _BANNER_WIDTH
    return "\n".join(["", "", rule, "", *(f"  {line}".rstrip() for line in lines), "", rule, ""])


def announce_setup_code() -> None:
    if get_settings().aptum_setup_code.strip():
        code_lines = [
            "Setup code: the value of APTUM_SETUP_CODE",
            "In Dokploy, find it in the Environment tab.",
        ]
    else:
        code_lines = ["Your setup code:", "", f"    {setup_code()}"]
    logger.warning(
        "%s",
        _banner(
            "APTUM IS NOT INSTALLED YET",
            "",
            *code_lines,
            "",
            "Open Aptum in your browser and enter it to continue.",
        ),
    )


def forget_setup_code() -> None:
    global _in_memory
    with _lock:
        _in_memory = None
        try:
            delete_private(SETUP_CODE_FILE)
        except OSError:
            logger.warning("The used setup code could not be deleted from APTUM_DATA_DIR")


def check_setup_code(value: str | None) -> None:
    setup_attempts.acquire(_KEY)
    if not secrets.compare_digest((value or "").strip().upper().encode(), setup_code().upper().encode()):
        raise ForbiddenError("Invalid setup code")
    setup_attempts.release(_KEY)
