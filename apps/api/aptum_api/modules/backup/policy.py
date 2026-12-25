"""Rules to restore a backup. Pure functions: no database."""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from typing import Literal

from aptum_api.common.constants import MAX_PROFILES_PER_USER
from aptum_api.common.utils import normalize_name
from aptum_api.core.exceptions import AptumError, ForbiddenError, NotFoundError
from aptum_api.core.permissions import HasPermissions, Permission, has_permission
from aptum_api.modules.backup.schemas import BackupProfile, RestoreChoice
from aptum_api.modules.profile import policy as profile_policy
from aptum_api.modules.profile.policy import ProfileLike

NAME_MAX_LENGTH = 60


@dataclass(frozen=True)
class Suggestion:
    action: Literal["add", "replace", "skip"]
    name: str
    profile_id: int | None = None


@dataclass
class _FinalProfile:
    id: int
    name: str
    is_default: bool = False


def check_choices(
    user: HasPermissions, choices: Sequence[RestoreChoice], in_file: int, profiles: Sequence[ProfileLike]
) -> None:
    """The set of profiles the account ends up with must follow the usual rules: at most 5, without
    repeated names. Only the final names count, so two profiles may swap theirs."""
    indexes = [choice.index for choice in choices]
    if len(set(indexes)) != len(indexes) or max(indexes) >= in_file:
        raise AptumError("Each profile of the backup can be restored only once")
    replaced = [choice.replace_profile_id for choice in choices if choice.replace_profile_id is not None]
    if len(set(replaced)) != len(replaced):
        raise AptumError("Each profile can be replaced only once")
    if set(replaced) - {profile.id for profile in profiles}:
        raise NotFoundError("Profile not found")
    if len(replaced) < len(choices) and not has_permission(user, Permission.profile_manage_multiple):
        raise ForbiddenError(f"Missing permission: {Permission.profile_manage_multiple.value}")

    final = [_FinalProfile(profile.id, profile.name) for profile in profiles if profile.id not in replaced]
    for position, choice in enumerate(choices, start=1):
        profile_policy.check_can_add(len(final))
        profile_policy.check_name(choice.name, final)
        final.append(_FinalProfile(-position, choice.name))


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
    in_file: Sequence[BackupProfile], profiles: Sequence[ProfileLike], *, empty: ProfileLike | None, can_add: bool
) -> list[Suggestion]:
    """Never suggests to delete data: it only replaces `empty`, the default profile while it has no CV,
    as in a new account. Without that, a backup with 5 profiles would not fit in it."""
    names = [profile.name for profile in profiles if profile is not empty]
    main, main_name = None, ""
    if empty is not None:
        main = next((i for i, profile in enumerate(in_file) if profile.is_default), 0)
        main_name = free_name(in_file[main].name, names)
        names.append(main_name)
    count = len(profiles)
    suggestions = []
    for index, profile in enumerate(in_file):
        if index == main:
            suggestions.append(Suggestion("replace", main_name, empty.id))
            continue
        name = free_name(profile.name, names)
        if can_add and count < MAX_PROFILES_PER_USER:
            count += 1
            names.append(name)
            suggestions.append(Suggestion("add", name))
        else:
            suggestions.append(Suggestion("skip", name))
    return suggestions
