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

PROFILE_ID = "5f0c1a52-6f0e-4d3b-9a51-2f7f4c1d8e90"
OLD_CV = """
INSERT INTO roles (id, name) VALUES (100, 'tester');
INSERT INTO users (id, email, is_active, role_id) VALUES (1, 'synthetic@example.com', true, 100);
INSERT INTO profiles (user_id, name, is_default, created_at) VALUES
    (1, 'Main', true, '2026-01-01'), (1, 'Zeta', false, '2026-01-02'), (1, 'Alpha', false, '2026-01-02');
INSERT INTO companies (id, name, normalized_name, is_consultancy)
    VALUES (1, 'Northwind Labs', 'northwind labs', false);
INSERT INTO skills (id, name, slug) VALUES (1, 'Python', 'python');
INSERT INTO skill_categories (profile_id, name, position) SELECT id, name, 1 FROM profiles;
INSERT INTO profile_skills (profile_id, skill_id, position) SELECT id, 1, 0 FROM profiles;
INSERT INTO profile_languages (profile_id, language_code, proficiency) SELECT id, 'es', 'Native' FROM profiles;
INSERT INTO educations (profile_id, institution, degree_id)
    SELECT id, name, (SELECT min(id) FROM degrees) FROM profiles;
INSERT INTO certifications (profile_id, name, issuing_organization) SELECT id, name, name FROM profiles;
INSERT INTO projects (profile_id, name) SELECT id, name FROM profiles;
INSERT INTO experiences (profile_id, position, employer_id, start_date, is_current)
    SELECT id, name, 1, '2024-01-01', true FROM profiles;
"""
NAMED_ROWS = {
    "skill_categories": "name",
    "educations": "institution",
    "certifications": "name",
    "projects": "name",
    "experiences": "position",
}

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
    profile = {"id": PROFILE_ID}
    conn.execute(sa.text("INSERT INTO profiles (id, user_id) VALUES (:id, 1)"), profile)
    conn.execute(sa.text("INSERT INTO skills (id, name, slug) VALUES (1, 'Python', 'python')"))
    conn.execute(sa.text(
        "INSERT INTO skill_categories (id, profile_id, name, position) VALUES (1, :id, 'Backend', 1)"
    ), profile)
    conn.execute(sa.text(
        "INSERT INTO profile_skills (profile_id, skill_id, category_id, position) VALUES (:id, 1, 1, 0)"
    ), profile)
    conn.execute(sa.text(
        "INSERT INTO profile_languages (profile_id, language_code, proficiency) VALUES (:id, 'es', 'Native')"
    ), profile)


def test_the_models_match_the_migrations(engine):
    alembic("check")


def test_the_downgrade_leaves_nothing_and_can_be_undone(engine):
    alembic("downgrade", "base")
    with engine.connect() as conn:
        tables = conn.execute(sa.text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")).scalars().all()
        enums = conn.execute(sa.text("SELECT count(*) FROM pg_type WHERE typtype = 'e'")).scalar()
    assert tables == ["alembic_version"] and enums == 0
    alembic("upgrade", "head")


def test_existing_cvs_get_a_uuid_and_keep_their_rows():
    wipe()
    alembic("upgrade", "0001")
    engine = sa.create_engine(URL)
    with engine.begin() as conn:
        conn.execute(sa.text(OLD_CV))

    def profiles(conn) -> list[tuple]:
        query = "SELECT id, name, is_default FROM profiles ORDER BY is_default DESC, created_at, id"
        return [tuple(row) for row in conn.execute(sa.text(query))]

    def check_rows(conn) -> None:
        for table, column in NAMED_ROWS.items():
            query = f"SELECT p.name, t.{column} FROM {table} t JOIN profiles p ON p.id = t.profile_id ORDER BY p.name"
            assert conn.execute(sa.text(query)).all() == [(name, name) for name in ("Alpha", "Main", "Zeta")], table
        for table in ("profile_skills", "profile_languages"):
            query = f"SELECT count(DISTINCT p.id) FROM {table} t JOIN profiles p ON p.id = t.profile_id"
            assert conn.execute(sa.text(query)).scalar() == 3, table

    alembic("upgrade", "head")
    with engine.connect() as conn:
        upgraded = profiles(conn)
        assert [row[1:] for row in upgraded] == [("Main", True), ("Zeta", False), ("Alpha", False)]
        assert {row[0].version for row in upgraded} == {4} and len({row[0] for row in upgraded}) == 3
        check_rows(conn)
    alembic("downgrade", "0001")
    with engine.begin() as conn:
        assert profiles(conn) == [(1, "Main", True), (2, "Zeta", False), (3, "Alpha", False)]
        check_rows(conn)
        added = "INSERT INTO profiles (user_id, name, is_default) VALUES (1, 'New', false) RETURNING id"
        assert conn.execute(sa.text(added)).scalar() == 4
    alembic("upgrade", "head")
    with engine.begin() as conn:
        conn.execute(sa.text("DELETE FROM profiles"))
        for table in (*NAMED_ROWS, "profile_skills", "profile_languages"):
            assert conn.execute(sa.text(f"SELECT count(*) FROM {table}")).scalar() == 0, table
    engine.dispose()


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
