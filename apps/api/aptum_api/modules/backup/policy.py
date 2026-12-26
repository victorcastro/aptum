"""Rules to restore a backup. Pure functions: no database."""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from typing import Literal
from uuid import UUID, uuid4

from aptum_api.common.constants import MAX_CVS_PER_USER
from aptum_api.common.utils import normalize_name
from aptum_api.core.exceptions import AptumError, ForbiddenError, NotFoundError
from aptum_api.core.permissions import HasPermissions, Permission, has_permission
from aptum_api.modules.backup.schemas import BackupCV, RestoreChoice
from aptum_api.modules.cvs import policy as cv_policy
from aptum_api.modules.cvs.policy import CVLike

NAME_MAX_LENGTH = 60


@dataclass(frozen=True)
class Suggestion:
    action: Literal["add", "replace", "skip"]
    name: str
    cv_id: UUID | None = None


@dataclass
class _FinalCV:
    id: UUID
    name: str
    is_default: bool = False


def check_choices(
    user: HasPermissions, choices: Sequence[RestoreChoice], in_file: int, cvs: Sequence[CVLike]
) -> None:
    """The set of CVs the account ends up with must follow the usual rules: at most 5, without
    repeated names. Only the final names count, so two CVs may swap theirs."""
    indexes = [choice.index for choice in choices]
    if len(set(indexes)) != len(indexes) or max(indexes) >= in_file:
        raise AptumError("Each CV of the backup can be restored only once")
    replaced = [choice.replace_cv_id for choice in choices if choice.replace_cv_id is not None]
    if len(set(replaced)) != len(replaced):
        raise AptumError("Each CV can be replaced only once")
    if set(replaced) - {cv.id for cv in cvs}:
        raise NotFoundError("CV not found")
    if len(replaced) < len(choices) and not has_permission(user, Permission.cv_manage_multiple):
        raise ForbiddenError(f"Missing permission: {Permission.cv_manage_multiple.value}")

    final = [_FinalCV(cv.id, cv.name) for cv in cvs if cv.id not in replaced]
    for choice in choices:
        cv_policy.check_can_add(len(final))
        cv_policy.check_name(choice.name, final)
        final.append(_FinalCV(uuid4(), choice.name))


def free_name(name: str, taken: Iterable[str]) -> str:
    """`name`, or `name (2)`, `name (3)`... when it is taken."""
    used = {normalize_name(other) for other in taken}
    candidate, number = name, 1
    while normalize_name(candidate) in used:
        number += 1
        suffix = f" ({number})"
        candidate = name[: NAME_MAX_LENGTH - len(suffix)].rstrip() + suffix
    return candidate


def suggest(
    in_file: Sequence[BackupCV], cvs: Sequence[CVLike], *, empty: CVLike | None, can_add: bool
) -> list[Suggestion]:
    """Never suggests to delete data: it only replaces `empty`, the default CV while it is empty,
    as in a new account. Without that, a backup with 5 CVs would not fit in it."""
    names = [cv.name for cv in cvs if cv is not empty]
    main, main_name = None, ""
    if empty is not None:
        main = next((i for i, cv in enumerate(in_file) if cv.is_default), 0)
        main_name = free_name(in_file[main].name, names)
        names.append(main_name)
    count = len(cvs)
    suggestions = []
    for index, cv in enumerate(in_file):
        if index == main:
            suggestions.append(Suggestion("replace", main_name, empty.id))
            continue
        name = free_name(cv.name, names)
        if can_add and count < MAX_CVS_PER_USER:
            count += 1
            names.append(name)
            suggestions.append(Suggestion("add", name))
        else:
            suggestions.append(Suggestion("skip", name))
    return suggestions
