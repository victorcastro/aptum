"""v0.3.0 profile uuids

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-25 22:10:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CV_TABLES = (
    "certifications",
    "educations",
    "experiences",
    "profile_languages",
    "profile_skills",
    "projects",
    "skill_categories",
)


def _convert_ids(old_type: str, new_type: str) -> None:
    op.execute(
        f"CREATE FUNCTION pg_temp.new_profile_id({old_type}) RETURNS {new_type} LANGUAGE sql STABLE "
        "AS 'SELECT new_id FROM pg_temp.profile_ids WHERE old_id = $1'"
    )
    for table in CV_TABLES:
        op.drop_constraint(op.f(f"fk_{table}_profile_id_profiles"), table, type_="foreignkey")
    op.execute("ALTER TABLE profiles ALTER COLUMN id DROP DEFAULT")
    op.execute(f"ALTER TABLE profiles ALTER COLUMN id TYPE {new_type} USING pg_temp.new_profile_id(id)")
    for table in CV_TABLES:
        op.execute(
            f"ALTER TABLE {table} ALTER COLUMN profile_id TYPE {new_type} USING pg_temp.new_profile_id(profile_id)"
        )
        op.create_foreign_key(
            op.f(f"fk_{table}_profile_id_profiles"), table, "profiles", ["profile_id"], ["id"], ondelete="CASCADE"
        )
    op.execute(f"DROP FUNCTION pg_temp.new_profile_id({old_type})")
    op.execute("DROP TABLE pg_temp.profile_ids")


def _keep_the_order_of_profiles_created_together() -> None:
    op.execute(
        "UPDATE profiles SET created_at = profiles.created_at + tied.place * interval '1 microsecond' "
        "FROM (SELECT id, row_number() OVER (PARTITION BY user_id, created_at ORDER BY id) - 1 AS place "
        "FROM profiles) AS tied WHERE tied.id = profiles.id AND tied.place > 0"
    )


def upgrade() -> None:
    _keep_the_order_of_profiles_created_together()
    op.execute(
        "CREATE TEMPORARY TABLE profile_ids AS SELECT id AS old_id, gen_random_uuid() AS new_id FROM profiles"
    )
    _convert_ids("integer", "uuid")
    op.execute("DROP SEQUENCE IF EXISTS profiles_id_seq")
    op.alter_column("profiles", "id", server_default=sa.text("gen_random_uuid()"))


def downgrade() -> None:
    op.execute(
        "CREATE TEMPORARY TABLE profile_ids AS SELECT id AS old_id, "
        "(row_number() OVER (ORDER BY created_at, id))::integer AS new_id FROM profiles"
    )
    _convert_ids("uuid", "integer")
    op.execute("CREATE SEQUENCE profiles_id_seq AS integer OWNED BY profiles.id")
    op.execute("SELECT setval('profiles_id_seq', (SELECT coalesce(max(id), 0) + 1 FROM profiles), false)")
    op.alter_column("profiles", "id", server_default=sa.text("nextval('profiles_id_seq'::regclass)"))
