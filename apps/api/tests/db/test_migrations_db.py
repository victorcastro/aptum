"""Migrations against a real, throwaway Postgres with pgvector (see tests/support/postgres.py)."""

import pytest
import sqlalchemy as sa
from support.postgres import URL, alembic, roles_sync, wipe

from aptum_api.core.permissions import DEFAULT_ROLE_PERMISSIONS
from aptum_api.db.base import Base
from aptum_api.main import app as _app  # noqa: F401

CV_ID = "5f0c1a52-6f0e-4d3b-9a51-2f7f4c1d8e90"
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

OLD_DETAILS = """
INSERT INTO skills (id, name, slug) VALUES (3, 'Kotlin', 'kotlin');
INSERT INTO experience_functions (experience_id, description) SELECT id, 'Built ' || position FROM experiences;
INSERT INTO experience_skills (experience_id, skill_id) SELECT id, 3 FROM experiences;
UPDATE profile_skills SET category_id = c.id FROM skill_categories c WHERE c.profile_id = profile_skills.profile_id;
UPDATE profiles SET embedding = array_fill(0.5, ARRAY[1536])::vector, headline = name, preferred_template = 'modern';
INSERT INTO roles (id, name) VALUES (101, 'limited');
INSERT INTO permissions (id, code, description) VALUES
    (100, 'profile:manage_multiple', 'Create additional CVs'), (101, 'skill:update_any', 'Rename skills');
INSERT INTO role_permissions (role_id, permission_id) VALUES (100, 100), (100, 101), (101, 101);
"""
RENAMED_TABLES = {
    "profiles": "cvs",
    "profile_languages": "cv_languages",
    "profile_skills": "cv_skills",
    **{
        table: table
        for table in (
            "skill_categories",
            "educations",
            "certifications",
            "projects",
            "experiences",
            "experience_functions",
            "experience_skills",
        )
    },
}

pytestmark = pytest.mark.postgres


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
    cv = {"id": CV_ID}
    conn.execute(sa.text("INSERT INTO cvs (id, user_id) VALUES (:id, 1)"), cv)
    conn.execute(sa.text("INSERT INTO skills (id, name, slug) VALUES (1, 'Python', 'python')"))
    conn.execute(sa.text(
        "INSERT INTO skill_categories (id, cv_id, name, position) VALUES (1, :id, 'Backend', 1)"
    ), cv)
    conn.execute(sa.text(
        "INSERT INTO cv_skills (cv_id, skill_id, category_id, position) VALUES (:id, 1, 1, 0)"
    ), cv)
    conn.execute(sa.text(
        "INSERT INTO cv_languages (cv_id, language_code, proficiency) VALUES (:id, 'es', 'Native')"
    ), cv)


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

    alembic("upgrade", "0002")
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
    alembic("upgrade", "0002")
    with engine.begin() as conn:
        conn.execute(sa.text("DELETE FROM profiles"))
        for table in (*NAMED_ROWS, "profile_skills", "profile_languages"):
            assert conn.execute(sa.text(f"SELECT count(*) FROM {table}")).scalar() == 0, table
    engine.dispose()


def _rows(conn, table: str, renamed: dict[str, str]) -> list[dict]:
    rows = conn.execute(sa.text(f"SELECT to_jsonb(t) FROM {table} t")).scalars().all()
    rows = [{renamed.get(key, key): value for key, value in row.items()} for row in rows]
    return sorted(rows, key=str)


def _names(conn) -> set[tuple[str, str]]:
    query = """
        SELECT 'constraint', conrelid::regclass::text || '.' || conname FROM pg_constraint
            WHERE connamespace = 'public'::regnamespace AND conrelid <> 0
        UNION SELECT 'relation', relname::text FROM pg_class WHERE relnamespace = 'public'::regnamespace
        UNION SELECT 'index', indexname::text FROM pg_indexes WHERE schemaname = 'public'
        UNION SELECT 'column', table_name || '.' || column_name FROM information_schema.columns
            WHERE table_schema = 'public'
        UNION SELECT 'type', typname::text FROM pg_type WHERE typnamespace = 'public'::regnamespace
    """
    return {tuple(row) for row in conn.execute(sa.text(query))}


def _granted(conn) -> dict[str, list[str]]:
    query = """
        SELECT r.name, array_agg(p.code ORDER BY p.code) FROM roles r
        JOIN role_permissions rp ON rp.role_id = r.id JOIN permissions p ON p.id = rp.permission_id GROUP BY r.name
    """
    return {name: codes for name, codes in conn.execute(sa.text(query))}


def test_profiles_become_cvs_and_keep_every_row_and_grant():
    wipe()
    alembic("upgrade", "0003")
    engine = sa.create_engine(URL)
    with engine.begin() as conn:
        conn.execute(sa.text(OLD_CV))
        conn.execute(sa.text(OLD_DETAILS))

    def snapshot(conn, tables, renamed=None) -> dict[str, list[dict]]:
        return {new: _rows(conn, old, renamed or {}) for old, new in tables.items()}

    with engine.connect() as conn:
        before = snapshot(conn, RENAMED_TABLES, {"profile_id": "cv_id"})
        old_names = _names(conn)
        old_grants = _granted(conn)
    assert all(len(rows) >= 1 for rows in before.values())
    assert old_grants == {"tester": ["profile:manage_multiple", "skill:update_any"], "limited": ["skill:update_any"]}

    alembic("upgrade", "0004")
    with engine.connect() as conn:
        assert snapshot(conn, {new: new for new in RENAMED_TABLES.values()}) == before
        assert not [name for _, name in _names(conn) if "profile" in name]
    roles_sync()
    with engine.begin() as conn:
        grants = _granted(conn)
        assert grants["tester"] == ["cv:manage_multiple", "skill:update_any"]
        assert grants["limited"] == ["skill:update_any"]
        assert "cv:manage_multiple" in grants["user"]
        assert conn.execute(sa.text("SELECT count(*) FROM permissions WHERE code LIKE 'profile%'")).scalar() == 0
        conn.execute(sa.text("INSERT INTO skills (id, name, slug) VALUES (2, 'Swift', 'swift')"))
        added = "INSERT INTO cv_skills (cv_id, skill_id, position) SELECT id, 2, 1 FROM cvs WHERE is_default RETURNING id"
        assert conn.execute(sa.text(added)).scalar() == 4
        conn.execute(sa.text("DELETE FROM cv_skills WHERE skill_id = 2"))

    alembic("downgrade", "0003")
    with engine.connect() as conn:
        assert snapshot(conn, RENAMED_TABLES, {"profile_id": "cv_id"}) == before
        assert _names(conn) == old_names
        assert _granted(conn)["tester"] == old_grants["tester"]
        assert _granted(conn)["limited"] == old_grants["limited"]
    alembic("upgrade", "head")
    with engine.begin() as conn:
        conn.execute(sa.text("DELETE FROM cvs"))
        for table in set(RENAMED_TABLES.values()):
            assert conn.execute(sa.text(f"SELECT count(*) FROM {table}")).scalar() == 0, table
    engine.dispose()


def test_the_target_role_is_added_and_removed_without_touching_the_cvs():
    wipe()
    alembic("upgrade", "0004")
    engine = sa.create_engine(URL)
    with engine.begin() as conn:
        _seed(conn)
        before = _rows(conn, "cvs", {})
    alembic("upgrade", "0005")
    with engine.begin() as conn:
        assert _rows(conn, "cvs", {}) == [{**before[0], "target_role": None}]
        conn.execute(sa.text("UPDATE cvs SET target_role = repeat('x', 255)"))
    alembic("downgrade", "0004")
    with engine.connect() as conn:
        assert _rows(conn, "cvs", {}) == before
    alembic("upgrade", "head")
    engine.dispose()


def test_projects_keep_the_order_they_were_added_in():
    wipe()
    alembic("upgrade", "0005")
    engine = sa.create_engine(URL)
    with engine.begin() as conn:
        _seed(conn)
        conn.execute(sa.text("INSERT INTO projects (cv_id, name) VALUES (:id, 'First'), (:id, 'Second')"), {"id": CV_ID})
        before = _rows(conn, "projects", {})
    alembic("upgrade", "0006")
    with engine.connect() as conn:
        added = conn.execute(sa.text("SELECT name, position FROM projects ORDER BY id")).all()
        assert added == [("First", 1), ("Second", 2)]
    alembic("downgrade", "0005")
    with engine.connect() as conn:
        assert _rows(conn, "projects", {}) == before
    alembic("upgrade", "head")
    engine.dispose()


def test_ai_stays_on_for_the_keys_already_saved():
    wipe()
    alembic("upgrade", "0005")
    engine = sa.create_engine(URL)
    with engine.begin() as conn:
        _seed(conn)
        conn.execute(
            sa.text(
                "INSERT INTO user_ai_settings (user_id, provider, model, api_key_encrypted, api_key_hint) "
                "SELECT min(id), 'openai', 'example-model', 'encrypted', 'abcd' FROM users"
            )
        )
        before = _rows(conn, "user_ai_settings", {})
    alembic("upgrade", "0006")
    with engine.connect() as conn:
        assert _rows(conn, "user_ai_settings", {}) == [{**before[0], "is_enabled": True}]
    alembic("downgrade", "0005")
    with engine.connect() as conn:
        assert _rows(conn, "user_ai_settings", {}) == before
    alembic("upgrade", "head")
    engine.dispose()


def test_every_name_is_the_one_the_models_produce(engine):
    with engine.connect() as conn:
        migrated = _names(conn)
    wipe()
    with engine.begin() as conn:
        conn.execute(sa.text("CREATE EXTENSION vector"))
        Base.metadata.create_all(conn)
        created = _names(conn)
    assert {row for row in migrated if "alembic_version" not in row[1]} == created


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


def test_new_cvs_get_their_defaults(engine):
    with engine.begin() as conn:
        _seed(conn)
        cv = conn.execute(sa.text("SELECT * FROM cvs")).mappings().one()
    assert cv["name"] == "Developer" and cv["is_default"] is True
    assert cv["links"] == [] and cv["work_preferences"] == [] and cv["available_immediately"] is False


def test_deleting_a_category_keeps_its_skills(engine):
    with engine.begin() as conn:
        _seed(conn)
        conn.execute(sa.text("DELETE FROM skill_categories"))
        assert conn.execute(sa.text("SELECT category_id FROM cv_skills")).scalar_one() is None


@pytest.mark.parametrize(
    "statement",
    [
        "INSERT INTO cvs (user_id, name, is_default) VALUES (1, 'Other', true)",
        "INSERT INTO cvs (user_id, name, is_default) VALUES (1, 'Developer', false)",
        "UPDATE cvs SET work_preferences = '{space}'",
        "UPDATE cv_languages SET proficiency = 'B3'",
        "UPDATE cv_skills SET category_id = 999",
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
