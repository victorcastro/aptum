from functools import lru_cache
from threading import BoundedSemaphore

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from aptum_api.common.constants import PASSWORD_MAX_LENGTH

_hasher = PasswordHasher()
_slots = BoundedSemaphore(2)


def hash_password(password: str) -> str:
    with _slots:
        return _hasher.hash(password)


@lru_cache(maxsize=1)
def _dummy_hash() -> str:
    return hash_password("no account has this password")


def verify_password(password_hash: str | None, password: str) -> bool:
    """Does the same work when there is no hash, so the time does not tell whether an account exists."""
    try:
        with_hash = password_hash or _dummy_hash()
        with _slots:
            _hasher.verify(with_hash, password[: PASSWORD_MAX_LENGTH + 1])
    except (VerificationError, InvalidHashError):
        return False
    return password_hash is not None


def needs_rehash(password_hash: str) -> bool:
    return _hasher.check_needs_rehash(password_hash)
