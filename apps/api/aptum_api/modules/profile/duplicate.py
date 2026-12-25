"""Copies a whole CV from one profile to another. The copy shares only catalog rows (companies,
skills, degrees, languages) with the original, so editing one never changes the other.

A new CV table must be added here: tests/test_profiles.py fails when one is missing.
"""

from collections.abc import Iterable
from copy import deepcopy
from uuid import UUID

from aptum_api.modules.profile.models import (
    Certification,
    Education,
    Experience,
    ExperienceFunction,
    Profile,
    ProfileLanguage,
    ProfileSkill,
    Project,
)
from aptum_api.modules.skill_categories.models import SkillCategory

_IDENTITY = frozenset({"id", "profile_id", "experience_id", "created_at", "updated_at"})
_PROFILE_IDENTITY = _IDENTITY | {"user_id", "name", "is_default"}


def _copy(row, skip: frozenset[str] = _IDENTITY, **fields):
    values = {
        column.key: deepcopy(getattr(row, column.key))
        for column in row.__table__.columns
        if column.key not in skip and column.key not in fields
    }
    return type(row)(**values, **fields)


def _by_id(rows: Iterable) -> list:
    """Oldest first, so the copies get their ids in the same order (ids break sorting ties)."""
    return sorted(rows, key=lambda row: row.id)


def copy_profile(source: Profile, name: str) -> Profile:
    """A non-default profile of the same user with the source's own fields and no CV rows yet."""
    return _copy(source, _PROFILE_IDENTITY, user_id=source.user_id, name=name, is_default=False)


def copy_categories(categories: Iterable[SkillCategory], profile_id: UUID) -> dict[int, SkillCategory]:
    """Copies for `profile_id`, by the id of the original. They must be flushed before
    `copy_cv`, which needs their ids."""
    return {category.id: _copy(category, profile_id=profile_id) for category in _by_id(categories)}


def copy_cv(source: Profile, target: Profile, categories: dict[int, SkillCategory]) -> None:
    """Every CV row of `source`, on `target`. `categories` is what `copy_categories` returned."""
    target.experiences = [_copy_experience(row) for row in _by_id(source.experiences)]
    target.educations = [_copy(row) for row in _by_id(source.educations)]
    target.languages = [_copy(row) for row in _by_id(source.languages)]
    target.certifications = [_copy(row) for row in _by_id(source.certifications)]
    target.projects = [_copy(row) for row in _by_id(source.projects)]
    target.skills = [
        _copy(row, category_id=None if row.category_id is None else categories[row.category_id].id)
        for row in _by_id(source.skills)
    ]


def _copy_experience(experience: Experience) -> Experience:
    return _copy(
        experience,
        functions=[_copy(function) for function in _by_id(experience.functions)],
        skills=list(experience.skills),
    )


COPIED_MODELS = (
    SkillCategory,
    Experience,
    ExperienceFunction,
    Education,
    ProfileLanguage,
    ProfileSkill,
    Certification,
    Project,
)
