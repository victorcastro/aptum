"""Encrypts the secrets users save, such as their AI API keys. The key lives in `APTUM_DATA_DIR`, apart from
the database, so a copy of the database alone does not reveal them."""

from threading import Lock

from cryptography.fernet import Fernet, InvalidToken

from aptum_api.core.data_dir import read_private, write_private
from aptum_api.core.exceptions import UnavailableError

KEY_FILE = "secrets.key"

_key_lock = Lock()


class UnreadableSecretError(Exception):
    pass


def _cipher() -> Fernet:
    try:
        with _key_lock:
            key = read_private(KEY_FILE)
            if key is None:
                key = Fernet.generate_key().decode()
                write_private(KEY_FILE, key)
        return Fernet(key.strip())
    except (OSError, ValueError) as exc:
        raise UnavailableError("The data directory cannot keep secrets; check APTUM_DATA_DIR") from exc


def encrypt(value: str) -> str:
    return _cipher().encrypt(value.encode()).decode()


def decrypt(token: str) -> str:
    try:
        return _cipher().decrypt(token.encode()).decode()
    except InvalidToken as exc:
        raise UnreadableSecretError from exc
