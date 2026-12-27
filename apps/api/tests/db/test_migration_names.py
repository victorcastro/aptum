import re

from aptum_api.db.prepare import MIGRATIONS
from aptum_api.main import app

MIGRATION_NAME = re.compile(r"\d{4}_v(\d+)_(\d+)_(\d+)_[a-z0-9_]+\.py")


def test_migrations_are_named_after_a_released_or_current_api_version():
    current = tuple(int(part) for part in app.version.split("."))
    names = sorted(path.name for path in (MIGRATIONS / "versions").glob("*.py"))
    assert names
    for name in names:
        match = MIGRATION_NAME.fullmatch(name)
        assert match, name
        assert tuple(int(part) for part in match.groups()) <= current, name
