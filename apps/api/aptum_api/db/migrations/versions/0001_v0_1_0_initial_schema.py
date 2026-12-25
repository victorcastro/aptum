"""v0.1.0 initial schema

Revision ID: 0001
Revises:
Create Date: 2026-12-25 03:35:18.422253
"""

from collections.abc import Sequence

import pgvector.sqlalchemy
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDUSTRIES = (
    ("Accounting", "accounting"),
    ("Airlines and Aviation", "airlines-aviation"),
    ("Automotive", "automotive"),
    ("Banking", "banking"),
    ("Biotechnology", "biotechnology"),
    ("Construction", "construction"),
    ("Consumer Goods", "consumer-goods"),
    ("Education", "education"),
    ("Energy and Utilities", "energy-utilities"),
    ("Entertainment", "entertainment"),
    ("Financial Services", "financial-services"),
    ("Fintech", "fintech"),
    ("Food and Beverage", "food-beverage"),
    ("Government", "government"),
    ("Healthcare", "healthcare"),
    ("Hospitality", "hospitality"),
    ("Human Resources", "human-resources"),
    ("Information Technology and Services", "information-technology-services"),
    ("Insurance", "insurance"),
    ("Legal Services", "legal-services"),
    ("Logistics and Supply Chain", "logistics-supply-chain"),
    ("Manufacturing", "manufacturing"),
    ("Marketing and Advertising", "marketing-advertising"),
    ("Media", "media"),
    ("Mining and Metals", "mining-metals"),
    ("Non-profit", "non-profit"),
    ("Oil and Gas", "oil-gas"),
    ("Pharmaceuticals", "pharmaceuticals"),
    ("Real Estate", "real-estate"),
    ("Retail", "retail"),
    ("Software Development", "software-development"),
    ("Telecommunications", "telecommunications"),
    ("Tourism", "tourism"),
    ("Transportation", "transportation"),
)

LANGUAGES = (
    ("af", "Afrikaans"),
    ("am", "Amharic"),
    ("ar", "Arabic"),
    ("az", "Azerbaijani"),
    ("be", "Belarusian"),
    ("bg", "Bulgarian"),
    ("bn", "Bengali"),
    ("bs", "Bosnian"),
    ("ca", "Catalan"),
    ("cs", "Czech"),
    ("cy", "Welsh"),
    ("da", "Danish"),
    ("de", "German"),
    ("el", "Greek"),
    ("en", "English"),
    ("es", "Spanish"),
    ("et", "Estonian"),
    ("eu", "Basque"),
    ("fa", "Persian"),
    ("fi", "Finnish"),
    ("fr", "French"),
    ("ga", "Irish"),
    ("gl", "Galician"),
    ("gn", "Guarani"),
    ("gu", "Gujarati"),
    ("he", "Hebrew"),
    ("hi", "Hindi"),
    ("hr", "Croatian"),
    ("hu", "Hungarian"),
    ("hy", "Armenian"),
    ("id", "Indonesian"),
    ("is", "Icelandic"),
    ("it", "Italian"),
    ("ja", "Japanese"),
    ("ka", "Georgian"),
    ("kk", "Kazakh"),
    ("km", "Khmer"),
    ("kn", "Kannada"),
    ("ko", "Korean"),
    ("lt", "Lithuanian"),
    ("lv", "Latvian"),
    ("mk", "Macedonian"),
    ("ml", "Malayalam"),
    ("mn", "Mongolian"),
    ("mr", "Marathi"),
    ("ms", "Malay"),
    ("my", "Burmese"),
    ("nb", "Norwegian Bokmål"),
    ("ne", "Nepali"),
    ("nl", "Dutch"),
    ("pa", "Punjabi"),
    ("pl", "Polish"),
    ("pt", "Portuguese"),
    ("qu", "Quechua"),
    ("ro", "Romanian"),
    ("ru", "Russian"),
    ("sk", "Slovak"),
    ("sl", "Slovenian"),
    ("sq", "Albanian"),
    ("sr", "Serbian"),
    ("sv", "Swedish"),
    ("sw", "Swahili"),
    ("ta", "Tamil"),
    ("te", "Telugu"),
    ("th", "Thai"),
    ("tl", "Tagalog"),
    ("tr", "Turkish"),
    ("uk", "Ukrainian"),
    ("ur", "Urdu"),
    ("uz", "Uzbek"),
    ("vi", "Vietnamese"),
    ("zh", "Chinese"),
)

LANGUAGE_LEVELS = (
    ("A1", "Beginner", "Can use basic phrases and introduce themselves."),
    ("A2", "Elementary", "Can handle simple, routine exchanges on familiar topics."),
    ("B1", "Intermediate", "Can deal with most work and travel situations and describe experiences."),
    ("B2", "Upper intermediate", "Can interact fluently with native speakers and write detailed texts on many topics."),
    ("C1", "Advanced", "Can use the language flexibly and effectively for professional and academic purposes."),
    ("C2", "Proficient", "Can understand virtually everything and express themselves precisely."),
    ("Native", "Native", "Mother tongue."),
)

DEGREES = (
    ("Technical Certificate", "Technical and vocational"),
    ("Technical Diploma", "Technical and vocational"),
    ("Advanced Technical Diploma", "Technical and vocational"),
    ("Associate Degree", "Technical and vocational"),
    ("Bachelor's Degree", "Undergraduate"),
    ("Bachelor of Science", "Undergraduate"),
    ("Bachelor of Arts", "Undergraduate"),
    ("Bachelor of Engineering", "Undergraduate"),
    ("Professional Degree", "Undergraduate"),
    ("Postgraduate Diploma", "Postgraduate"),
    ("Master's Degree", "Postgraduate"),
    ("Master of Science", "Postgraduate"),
    ("Master of Arts", "Postgraduate"),
    ("Master of Business Administration (MBA)", "Postgraduate"),
    ("Doctorate (PhD)", "Postgraduate"),
    ("Professional Certificate", "Other"),
    ("Bootcamp Certificate", "Other"),
)

TABLES = (
    "degrees",
    "industries",
    "installation",
    "language_levels",
    "languages",
    "permissions",
    "roles",
    "role_permissions",
    "users",
    "audit_logs",
    "companies",
    "profiles",
    "skills",
    "user_sessions",
    "certifications",
    "educations",
    "experiences",
    "profile_languages",
    "projects",
    "skill_categories",
    "experience_functions",
    "experience_skills",
    "profile_skills",
)

ENUM_TYPES = ("employment_type", "work_mode")


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    degrees = op.create_table(
        "degrees",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("level", sa.String(length=40), nullable=False),
        sa.Column("rank", sa.SmallInteger(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_degrees")),
        sa.UniqueConstraint("name", name=op.f("uq_degrees_name")),
        sa.UniqueConstraint("rank", name=op.f("uq_degrees_rank")),
    )
    industries = op.create_table(
        "industries",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_industries")),
        sa.UniqueConstraint("name", name=op.f("uq_industries_name")),
        sa.UniqueConstraint("slug", name=op.f("uq_industries_slug")),
    )
    op.create_table(
        "installation",
        sa.Column("id", sa.SmallInteger(), autoincrement=False, nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("multi_accounts", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("id = 1", name=op.f("ck_installation_single_row")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_installation")),
    )
    language_levels = op.create_table(
        "language_levels",
        sa.Column("code", sa.String(length=8), nullable=False),
        sa.Column("name", sa.String(length=40), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=False),
        sa.Column("rank", sa.SmallInteger(), nullable=False),
        sa.PrimaryKeyConstraint("code", name=op.f("pk_language_levels")),
        sa.UniqueConstraint("rank", name=op.f("uq_language_levels_rank")),
    )
    languages = op.create_table(
        "languages",
        sa.Column("code", sa.String(length=2), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.PrimaryKeyConstraint("code", name=op.f("pk_languages")),
        sa.UniqueConstraint("name", name=op.f("uq_languages_name")),
    )
    op.create_table(
        "permissions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_permissions")),
        sa.UniqueConstraint("code", name=op.f("uq_permissions_code")),
    )
    op.create_table(
        "roles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=32), nullable=False),
        sa.Column("description", sa.String(length=255), server_default="", nullable=False),
        sa.Column("is_system", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_roles")),
        sa.UniqueConstraint("name", name=op.f("uq_roles_name")),
    )
    op.create_table(
        "role_permissions",
        sa.Column("role_id", sa.Integer(), nullable=False),
        sa.Column("permission_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["permission_id"],
            ["permissions.id"],
            name=op.f("fk_role_permissions_permission_id_permissions"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["role_id"], ["roles.id"], name=op.f("fk_role_permissions_role_id_roles"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("role_id", "permission_id", name=op.f("pk_role_permissions")),
    )
    op.create_index(op.f("ix_role_permissions_permission_id"), "role_permissions", ["permission_id"], unique=False)
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=True),
        sa.Column("must_change_password", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("role_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("email = lower(btrim(email))", name=op.f("ck_users_email_normalized")),
        sa.ForeignKeyConstraint(["role_id"], ["roles.id"], name=op.f("fk_users_role_id_roles"), ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
    )
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=True)
    op.create_index(op.f("ix_users_role_id"), "users", ["role_id"], unique=False)
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.BigInteger(), nullable=False),
        sa.Column("actor_user_id", sa.Integer(), nullable=True),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("entity_type", sa.String(length=32), nullable=False),
        sa.Column("entity_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "changes", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["actor_user_id"], ["users.id"], name=op.f("fk_audit_logs_actor_user_id_users"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_audit_logs")),
    )
    op.create_index(op.f("ix_audit_logs_actor_user_id"), "audit_logs", ["actor_user_id"], unique=False)
    op.create_index(op.f("ix_audit_logs_created_at"), "audit_logs", ["created_at"], unique=False)
    op.create_index("ix_audit_logs_entity_type_entity_id", "audit_logs", ["entity_type", "entity_id"], unique=False)
    op.create_table(
        "companies",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("normalized_name", sa.String(length=255), nullable=False),
        sa.Column("industry_id", sa.Integer(), nullable=True),
        sa.Column("city", sa.String(length=120), nullable=True),
        sa.Column("country_code", sa.String(length=2), nullable=True),
        sa.Column("website", sa.String(length=255), nullable=True),
        sa.Column("logo_url", sa.String(length=500), nullable=True),
        sa.Column("is_consultancy", sa.Boolean(), nullable=False),
        sa.Column("created_by_user_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["users.id"],
            name=op.f("fk_companies_created_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["industry_id"], ["industries.id"], name=op.f("fk_companies_industry_id_industries"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_companies")),
        sa.UniqueConstraint("normalized_name", name=op.f("uq_companies_normalized_name")),
    )
    op.create_index(op.f("ix_companies_industry_id"), "companies", ["industry_id"], unique=False)
    op.create_table(
        "profiles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=60), server_default="Developer", nullable=False),
        sa.Column("is_default", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("first_name", sa.String(length=120), nullable=True),
        sa.Column("last_name", sa.String(length=120), nullable=True),
        sa.Column("headline", sa.String(length=255), nullable=True),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("phone", sa.String(length=40), nullable=True),
        sa.Column("contact_email", sa.String(length=255), nullable=True),
        sa.Column("based_in", sa.String(length=2), nullable=True),
        sa.Column("preferred_template", sa.String(length=40), nullable=True),
        sa.Column(
            "links", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False
        ),
        sa.Column("work_authorization", sa.String(length=32), nullable=True),
        sa.Column("work_authorization_country", sa.String(length=2), nullable=True),
        sa.Column("available_immediately", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "work_preferences", postgresql.ARRAY(sa.String(length=16)), server_default=sa.text("'{}'"), nullable=False
        ),
        sa.Column("timezone_label", sa.String(length=16), nullable=True),
        sa.Column("embedding", pgvector.sqlalchemy.vector.VECTOR(dim=1536), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "work_authorization IS NULL OR work_authorization IN ('authorized', 'requires_sponsorship')",
            name=op.f("ck_profiles_work_authorization_allowed"),
        ),
        sa.CheckConstraint(
            "work_preferences <@ ARRAY['remote', 'onsite', 'hybrid', 'relocation']::varchar[]",
            name=op.f("ck_profiles_work_preferences_allowed"),
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_profiles_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_profiles")),
        sa.UniqueConstraint("user_id", "name", name="uq_profiles_user_id_name"),
    )
    op.create_index(
        "uq_profiles_user_id_default", "profiles", ["user_id"], unique=True, postgresql_where=sa.text("is_default")
    )
    op.create_table(
        "skills",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("created_by_user_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"], ["users.id"], name=op.f("fk_skills_created_by_user_id_users"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_skills")),
        sa.UniqueConstraint("slug", name=op.f("uq_skills_slug")),
    )
    op.create_table(
        "user_sessions",
        sa.Column("id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_user_sessions_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_sessions")),
        sa.UniqueConstraint("token_hash", name=op.f("uq_user_sessions_token_hash")),
    )
    op.create_index(op.f("ix_user_sessions_user_id"), "user_sessions", ["user_id"], unique=False)
    op.create_table(
        "certifications",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("profile_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("issuing_organization", sa.String(length=255), nullable=False),
        sa.Column("issue_date", sa.Date(), nullable=True),
        sa.Column("expiration_date", sa.Date(), nullable=True),
        sa.Column("credential_id", sa.String(length=255), nullable=True),
        sa.Column("credential_url", sa.String(length=500), nullable=True),
        sa.Column("show_credential_url", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "expiration_date IS NULL OR EXTRACT(day FROM expiration_date) = 1",
            name=op.f("ck_certifications_expiration_date_first_day"),
        ),
        sa.CheckConstraint(
            "issue_date IS NULL OR EXTRACT(day FROM issue_date) = 1",
            name=op.f("ck_certifications_issue_date_first_day"),
        ),
        sa.CheckConstraint(
            "issue_date IS NULL OR expiration_date IS NULL OR expiration_date >= issue_date",
            name=op.f("ck_certifications_date_range"),
        ),
        sa.ForeignKeyConstraint(
            ["profile_id"], ["profiles.id"], name=op.f("fk_certifications_profile_id_profiles"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_certifications")),
    )
    op.create_index(op.f("ix_certifications_profile_id"), "certifications", ["profile_id"], unique=False)
    op.create_table(
        "educations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("profile_id", sa.Integer(), nullable=False),
        sa.Column("institution", sa.String(length=255), nullable=False),
        sa.Column("degree_id", sa.Integer(), nullable=False),
        sa.Column("field_of_study", sa.String(length=255), nullable=True),
        sa.Column("location_city", sa.String(length=120), nullable=True),
        sa.Column("location_country_code", sa.String(length=2), nullable=True),
        sa.Column("start_year", sa.SmallInteger(), nullable=True),
        sa.Column("end_year", sa.SmallInteger(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "start_year IS NULL OR end_year IS NULL OR end_year >= start_year", name=op.f("ck_educations_year_range")
        ),
        sa.ForeignKeyConstraint(
            ["degree_id"], ["degrees.id"], name=op.f("fk_educations_degree_id_degrees"), ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["profile_id"], ["profiles.id"], name=op.f("fk_educations_profile_id_profiles"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_educations")),
    )
    op.create_index(op.f("ix_educations_degree_id"), "educations", ["degree_id"], unique=False)
    op.create_index(op.f("ix_educations_profile_id"), "educations", ["profile_id"], unique=False)
    op.create_table(
        "experiences",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("profile_id", sa.Integer(), nullable=False),
        sa.Column("position", sa.String(length=255), nullable=False),
        sa.Column("employer_id", sa.Integer(), nullable=False),
        sa.Column("client_id", sa.Integer(), nullable=True),
        sa.Column(
            "employment_type",
            sa.Enum(
                "full_time",
                "part_time",
                "contract",
                "freelance",
                "self_employed",
                "internship",
                "apprenticeship",
                "temporary",
                name="employment_type",
            ),
            nullable=True,
        ),
        sa.Column("work_mode", sa.Enum("remote", "onsite", "hybrid", name="work_mode"), nullable=True),
        sa.Column("location_city", sa.String(length=120), nullable=True),
        sa.Column("location_country_code", sa.String(length=2), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("is_current", sa.Boolean(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("area", sa.String(length=16), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "area IS NULL OR area IN ('backend', 'frontend_web', 'frontend_mobile', 'fullstack', 'ai', 'other')",
            name=op.f("ck_experiences_area_allowed"),
        ),
        sa.CheckConstraint(
            "end_date IS NULL OR EXTRACT(day FROM end_date) = 1", name=op.f("ck_experiences_end_date_first_day")
        ),
        sa.CheckConstraint("is_current = (end_date IS NULL)", name=op.f("ck_experiences_is_current_matches_end_date")),
        sa.CheckConstraint(
            "start_date IS NULL OR EXTRACT(day FROM start_date) = 1", name=op.f("ck_experiences_start_date_first_day")
        ),
        sa.CheckConstraint(
            "start_date IS NULL OR end_date IS NULL OR end_date >= start_date", name=op.f("ck_experiences_date_range")
        ),
        sa.ForeignKeyConstraint(
            ["client_id"], ["companies.id"], name=op.f("fk_experiences_client_id_companies"), ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["employer_id"], ["companies.id"], name=op.f("fk_experiences_employer_id_companies"), ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["profile_id"], ["profiles.id"], name=op.f("fk_experiences_profile_id_profiles"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_experiences")),
    )
    op.create_index(op.f("ix_experiences_client_id"), "experiences", ["client_id"], unique=False)
    op.create_index(op.f("ix_experiences_employer_id"), "experiences", ["employer_id"], unique=False)
    op.create_index("ix_experiences_profile_id_start_date", "experiences", ["profile_id", "start_date"], unique=False)
    op.create_table(
        "profile_languages",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("profile_id", sa.Integer(), nullable=False),
        sa.Column("language_code", sa.String(length=2), nullable=False),
        sa.Column("proficiency", sa.String(length=8), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.ForeignKeyConstraint(
            ["language_code"], ["languages.code"], name=op.f("fk_profile_languages_language_code_languages")
        ),
        sa.ForeignKeyConstraint(
            ["proficiency"], ["language_levels.code"], name=op.f("fk_profile_languages_proficiency_language_levels")
        ),
        sa.ForeignKeyConstraint(
            ["profile_id"], ["profiles.id"], name=op.f("fk_profile_languages_profile_id_profiles"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_profile_languages")),
        sa.UniqueConstraint("profile_id", "language_code", name=op.f("uq_profile_languages_profile_id")),
    )
    op.create_table(
        "projects",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("profile_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("url", sa.String(length=500), nullable=True),
        sa.Column("show_url", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "end_date IS NULL OR EXTRACT(day FROM end_date) = 1", name=op.f("ck_projects_end_date_first_day")
        ),
        sa.CheckConstraint(
            "start_date IS NULL OR EXTRACT(day FROM start_date) = 1", name=op.f("ck_projects_start_date_first_day")
        ),
        sa.CheckConstraint(
            "start_date IS NULL OR end_date IS NULL OR end_date >= start_date", name=op.f("ck_projects_date_range")
        ),
        sa.ForeignKeyConstraint(
            ["profile_id"], ["profiles.id"], name=op.f("fk_projects_profile_id_profiles"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_projects")),
    )
    op.create_index(op.f("ix_projects_profile_id"), "projects", ["profile_id"], unique=False)
    op.create_table(
        "skill_categories",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("profile_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=40), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["profile_id"], ["profiles.id"], name=op.f("fk_skill_categories_profile_id_profiles"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_skill_categories")),
        sa.UniqueConstraint("profile_id", "name", name=op.f("uq_skill_categories_profile_id")),
    )
    op.create_index(op.f("ix_skill_categories_profile_id"), "skill_categories", ["profile_id"], unique=False)
    op.create_table(
        "experience_functions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("experience_id", sa.Integer(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["experience_id"],
            ["experiences.id"],
            name=op.f("fk_experience_functions_experience_id_experiences"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_experience_functions")),
    )
    op.create_index(
        op.f("ix_experience_functions_experience_id"), "experience_functions", ["experience_id"], unique=False
    )
    op.create_table(
        "experience_skills",
        sa.Column("experience_id", sa.Integer(), nullable=False),
        sa.Column("skill_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["experience_id"],
            ["experiences.id"],
            name=op.f("fk_experience_skills_experience_id_experiences"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["skill_id"], ["skills.id"], name=op.f("fk_experience_skills_skill_id_skills"), ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("experience_id", "skill_id", name=op.f("pk_experience_skills")),
    )
    op.create_index(op.f("ix_experience_skills_skill_id"), "experience_skills", ["skill_id"], unique=False)
    op.create_table(
        "profile_skills",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("profile_id", sa.Integer(), nullable=False),
        sa.Column("skill_id", sa.Integer(), nullable=False),
        sa.Column("category_id", sa.Integer(), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["skill_categories.id"],
            name=op.f("fk_profile_skills_category_id_skill_categories"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["profile_id"], ["profiles.id"], name=op.f("fk_profile_skills_profile_id_profiles"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["skill_id"], ["skills.id"], name=op.f("fk_profile_skills_skill_id_skills"), ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_profile_skills")),
        sa.UniqueConstraint("profile_id", "skill_id", name=op.f("uq_profile_skills_profile_id")),
    )
    op.create_index(op.f("ix_profile_skills_category_id"), "profile_skills", ["category_id"], unique=False)
    op.create_index(op.f("ix_profile_skills_skill_id"), "profile_skills", ["skill_id"], unique=False)

    op.bulk_insert(industries, [{"name": name, "slug": slug} for name, slug in INDUSTRIES])
    op.bulk_insert(languages, [{"code": code, "name": name} for code, name in LANGUAGES])
    op.bulk_insert(
        language_levels,
        [
            {"code": code, "name": name, "description": description, "rank": rank}
            for rank, (code, name, description) in enumerate(LANGUAGE_LEVELS, start=1)
        ],
    )
    op.bulk_insert(
        degrees,
        [{"name": name, "level": level, "rank": rank} for rank, (name, level) in enumerate(DEGREES, start=1)],
    )


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_table(table)
    for enum_type in ENUM_TYPES:
        op.execute(f"DROP TYPE {enum_type}")
