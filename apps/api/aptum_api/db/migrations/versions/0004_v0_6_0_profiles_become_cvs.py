"""v0.6.0 profiles become cvs

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-26 18:00:00.000000
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = (
    ("profiles", "cvs"),
    ("profile_languages", "cv_languages"),
    ("profile_skills", "cv_skills"),
)
CV_TABLES = (
    "certifications",
    "cv_languages",
    "cv_skills",
    "educations",
    "experiences",
    "projects",
    "skill_categories",
)
CONSTRAINTS = (
    ("cvs", "pk_profiles", "pk_cvs"),
    ("cvs", "fk_profiles_user_id_users", "fk_cvs_user_id_users"),
    ("cvs", "uq_profiles_user_id_name", "uq_cvs_user_id_name"),
    ("cvs", "ck_profiles_work_authorization_allowed", "ck_cvs_work_authorization_allowed"),
    ("cvs", "ck_profiles_work_preferences_allowed", "ck_cvs_work_preferences_allowed"),
    ("cv_languages", "pk_profile_languages", "pk_cv_languages"),
    ("cv_languages", "uq_profile_languages_profile_id", "uq_cv_languages_cv_id"),
    ("cv_languages", "fk_profile_languages_profile_id_profiles", "fk_cv_languages_cv_id_cvs"),
    (
        "cv_languages",
        "fk_profile_languages_language_code_languages",
        "fk_cv_languages_language_code_languages",
    ),
    (
        "cv_languages",
        "fk_profile_languages_proficiency_language_levels",
        "fk_cv_languages_proficiency_language_levels",
    ),
    ("cv_skills", "pk_profile_skills", "pk_cv_skills"),
    ("cv_skills", "uq_profile_skills_profile_id", "uq_cv_skills_cv_id"),
    ("cv_skills", "fk_profile_skills_profile_id_profiles", "fk_cv_skills_cv_id_cvs"),
    ("cv_skills", "fk_profile_skills_skill_id_skills", "fk_cv_skills_skill_id_skills"),
    (
        "cv_skills",
        "fk_profile_skills_category_id_skill_categories",
        "fk_cv_skills_category_id_skill_categories",
    ),
    ("certifications", "fk_certifications_profile_id_profiles", "fk_certifications_cv_id_cvs"),
    ("educations", "fk_educations_profile_id_profiles", "fk_educations_cv_id_cvs"),
    ("experiences", "fk_experiences_profile_id_profiles", "fk_experiences_cv_id_cvs"),
    ("projects", "fk_projects_profile_id_profiles", "fk_projects_cv_id_cvs"),
    ("skill_categories", "fk_skill_categories_profile_id_profiles", "fk_skill_categories_cv_id_cvs"),
    ("skill_categories", "uq_skill_categories_profile_id", "uq_skill_categories_cv_id"),
)
INDEXES = (
    ("uq_profiles_user_id_default", "uq_cvs_user_id_default"),
    ("ix_certifications_profile_id", "ix_certifications_cv_id"),
    ("ix_educations_profile_id", "ix_educations_cv_id"),
    ("ix_experiences_profile_id_start_date", "ix_experiences_cv_id_start_date"),
    ("ix_projects_profile_id", "ix_projects_cv_id"),
    ("ix_skill_categories_profile_id", "ix_skill_categories_cv_id"),
    ("ix_profile_skills_category_id", "ix_cv_skills_category_id"),
    ("ix_profile_skills_skill_id", "ix_cv_skills_skill_id"),
)
SEQUENCES = (
    ("profile_languages_id_seq", "cv_languages_id_seq"),
    ("profile_skills_id_seq", "cv_skills_id_seq"),
)
OLD_PERMISSION = "profile:manage_multiple"
NEW_PERMISSION = "cv:manage_multiple"


def _rename_not_null_constraints(old: str, new: str) -> None:
    """Postgres 18 names these constraints and keeps the old name when a table or column is renamed."""
    tables = ", ".join(f"'{table}'" for table in ("cvs", *CV_TABLES))
    new_name = f"replace(conname::text, '{old}', '{new}')"
    op.execute(
        f"""
        DO $$
        DECLARE item record;
        BEGIN
            FOR item IN
                SELECT conrelid::regclass AS table_name, conname AS old_name, {new_name} AS new_name
                FROM pg_constraint
                WHERE contype = 'n' AND conrelid = ANY (ARRAY[{tables}]::regclass[]) AND conname <> {new_name}
            LOOP
                EXECUTE format(
                    'ALTER TABLE %s RENAME CONSTRAINT %I TO %I', item.table_name, item.old_name, item.new_name
                );
            END LOOP;
        END $$
        """
    )


def _rename_permission(old: str, new: str) -> None:
    op.execute(f"UPDATE permissions SET code = '{new}' WHERE code = '{old}'")


def upgrade() -> None:
    for old, new in TABLES:
        op.rename_table(old, new)
    for table in CV_TABLES:
        op.alter_column(table, "profile_id", new_column_name="cv_id")
    for table, old, new in CONSTRAINTS:
        op.execute(f"ALTER TABLE {table} RENAME CONSTRAINT {old} TO {new}")
    _rename_not_null_constraints("profile", "cv")
    for old, new in INDEXES:
        op.execute(f"ALTER INDEX {old} RENAME TO {new}")
    for old, new in SEQUENCES:
        op.execute(f"ALTER SEQUENCE {old} RENAME TO {new}")
    _rename_permission(OLD_PERMISSION, NEW_PERMISSION)


def downgrade() -> None:
    _rename_permission(NEW_PERMISSION, OLD_PERMISSION)
    for old, new in SEQUENCES:
        op.execute(f"ALTER SEQUENCE {new} RENAME TO {old}")
    for old, new in INDEXES:
        op.execute(f"ALTER INDEX {new} RENAME TO {old}")
    _rename_not_null_constraints("cv", "profile")
    for table, old, new in CONSTRAINTS:
        op.execute(f"ALTER TABLE {table} RENAME CONSTRAINT {new} TO {old}")
    for table in CV_TABLES:
        op.alter_column(table, "cv_id", new_column_name="profile_id")
    for old, new in TABLES:
        op.rename_table(new, old)
