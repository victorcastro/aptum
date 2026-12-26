"""Rules for a user's set of CVs. Pure functions: no database."""

from collections.abc import Iterable
from typing import Protocol
from uuid import UUID

from aptum_api.common.constants import MAX_CVS_PER_USER
from aptum_api.common.utils import normalize_name
from aptum_api.core.exceptions import ConflictError


class CVLike(Protocol):
    id: UUID
    name: str
    is_default: bool


def check_can_add(count: int) -> None:
    if count >= MAX_CVS_PER_USER:
        raise ConflictError(f"An account can have at most {MAX_CVS_PER_USER} CVs")


def check_name(name: str, cvs: Iterable[CVLike], cv_id: UUID | None = None) -> None:
    """409 when another CV of the user has the same normalized name."""
    if any(p.id != cv_id and normalize_name(p.name) == normalize_name(name) for p in cvs):
        raise ConflictError("A CV with that name already exists")


def check_can_delete(cv: CVLike) -> None:
    """The default stays, so a user always has one."""
    if cv.is_default:
        raise ConflictError("The default CV cannot be deleted; make another one the default first")
