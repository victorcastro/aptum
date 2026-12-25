"""Migrations against a real, throwaway Postgres with pgvector. Skipped unless MIGRATION_TEST_DATABASE_URL is set.

    docker run -d --rm --name aptum-pg-test -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=aptum \
        -p 55432:5432 pgvector/pgvector:pg18
    MIGRATION_TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:55432/aptum uv run pytest

The database is wiped (its `public` schema dropped) at the start: never point this at real data.
"""

import os
import subprocess
import sys
from pathlib import Path

import pytest
import sqlalchemy as sa

from aptum_api.core.permissions import DEFAULT_ROLE_PERMISSIONS

URL = os.environ.get("MIGRATION_TEST_DATABASE_URL")
ROOT = Path(__file__).resolve().parent.parent

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")


def _run(*command: str, stdin: str | None = None) -> str:
    env = {**os.environ, "DATABASE_URL": URL}
    return subprocess.run(command, cwd=ROOT, env=env, check=True, capture_output=True, text=True, input=stdin).stdout


def alembic(*args: str) -> None:
    _run("alembic", *args)


def roles_sync() -> None:
    _run(sys.executable, "-m", "aptum_api.modules.roles.sync")


def wipe() -> None:
    """Drops everything, whatever an earlier run left."""
    engine = sa.create_engine(URL)
    with engine.begin() as conn:
        conn.execute(sa.text("DROP SCHEMA public CASCADE"))
        conn.execute(sa.text("CREATE SCHEMA public"))
    engine.dispose()


@pytest.fixture
def engine():
    wipe()
    alembic("upgrade", "head")
    engine = sa.create_engine(URL)
    yield engine
    engine.dispose()


def _seed(conn) -> None:
    conn.execute(sa.text("INSERT INTO roles (id, name) VALUES (100, 'tester')"))
    conn.execute(sa.text(
        "INSERT INTO users (id, email, is_active, role_id) VALUES (1, 'synthetic@example.com', true, 100)"
    ))
    conn.execute(sa.text("INSERT INTO profiles (id, user_id) VALUES (1, 1)"))
    conn.execute(sa.text("INSERT INTO skills (id, name, slug) VALUES (1, 'Python', 'python')"))
    conn.execute(sa.text("INSERT INTO skill_categories (id, profile_id, name, position) VALUES (1, 1, 'Backend', 1)"))
    conn.execute(sa.text(
        "INSERT INTO profile_skills (profile_id, skill_id, category_id, position) VALUES (1, 1, 1, 0)"
    ))
    conn.execute(sa.text(
        "INSERT INTO profile_languages (profile_id, language_code, proficiency) VALUES (1, 'es', 'Native')"
    ))


def test_the_models_match_the_migrations(engine):
    alembic("check")


def test_the_downgrade_leaves_nothing_and_can_be_undone(engine):
    alembic("downgrade", "base")
    with engine.connect() as conn:
        tables = conn.execute(sa.text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")).scalars().all()
        enums = conn.execute(sa.text("SELECT count(*) FROM pg_type WHERE typtype = 'e'")).scalar()
    assert tables == ["alembic_version"] and enums == 0
    alembic("upgrade", "head")


def test_the_catalogs_are_seeded(engine):
    with engine.connect() as conn:
        sizes = {
            table: conn.execute(sa.text(f"SELECT count(*) FROM {table}")).scalar()
            for table in ("industries", "languages", "language_levels", "degrees")
        }
        levels = conn.execute(sa.text("SELECT code FROM language_levels ORDER BY rank")).scalars().all()
        spanish = conn.execute(sa.text("SELECT name FROM languages WHERE code = 'es'")).scalar()
    assert sizes == {"industries": 34, "languages": 72, "language_levels": 7, "degrees": 17}
    assert levels == ["A1", "A2", "B1", "B2", "C1", "C2", "Native"]
    assert spanish == "Spanish"


def test_the_roles_come_from_the_sync_and_it_can_run_again(engine):
    def audited() -> int:
        with engine.connect() as conn:
            return conn.execute(sa.text("SELECT count(*) FROM audit_logs")).scalar()

    with engine.connect() as conn:
        assert conn.execute(sa.text("SELECT count(*) FROM roles")).scalar() == 0
    roles_sync()
    with engine.connect() as conn:
        granted = dict(conn.execute(sa.text(
            "SELECT r.name, array_agg(p.code) FROM roles r JOIN role_permissions rp ON rp.role_id = r.id "
            "JOIN permissions p ON p.id = rp.permission_id GROUP BY r.name"
        )).all())
        assert conn.execute(sa.text("SELECT bool_and(is_system) FROM roles")).scalar() is True
    assert {name: set(codes) for name, codes in granted.items()} == {
        role.value: {permission.value for permission in permissions}
        for role, permissions in DEFAULT_ROLE_PERMISSIONS.items()
    }
    first = audited()
    roles_sync()
    assert audited() == first


def test_new_profiles_get_their_defaults(engine):
    with engine.begin() as conn:
        _seed(conn)
        profile = conn.execute(sa.text("SELECT * FROM profiles")).mappings().one()
    assert profile["name"] == "Developer" and profile["is_default"] is True
    assert profile["links"] == [] and profile["work_preferences"] == [] and profile["available_immediately"] is False


def test_deleting_a_category_keeps_its_skills(engine):
    with engine.begin() as conn:
        _seed(conn)
        conn.execute(sa.text("DELETE FROM skill_categories"))
        assert conn.execute(sa.text("SELECT category_id FROM profile_skills")).scalar_one() is None


@pytest.mark.parametrize(
    "statement",
    [
        "INSERT INTO profiles (user_id, name, is_default) VALUES (1, 'Other', true)",
        "INSERT INTO profiles (user_id, name, is_default) VALUES (1, 'Developer', false)",
        "UPDATE profiles SET work_preferences = '{space}'",
        "UPDATE profile_languages SET proficiency = 'B3'",
        "UPDATE profile_skills SET category_id = 999",
        "UPDATE users SET email = 'Mixed@example.com'",
        "INSERT INTO installation (id, name) VALUES (2, 'Second')",
        "DELETE FROM roles",
    ],
)
def test_the_database_refuses_invalid_data(engine, statement):
    with engine.begin() as conn:
        _seed(conn)
    with engine.begin() as conn, pytest.raises(sa.exc.IntegrityError):
        conn.execute(sa.text(statement))
