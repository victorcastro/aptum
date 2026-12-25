from datetime import UTC, date, datetime
from uuid import UUID, uuid4

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    false,
    func,
    select,
    text,
    true,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from aptum_api.common.constants import DEFAULT_PROFILE_NAME, EMBEDDING_DIM
from aptum_api.common.enums import (
    EmploymentType,
    ExperienceArea,
    WorkAuthorization,
    WorkMode,
    WorkPreference,
)
from aptum_api.db.base import Base, TimestampMixin
from aptum_api.db.constraints import (
    array_values_check,
    date_range_check,
    in_values_check,
    month_precision_checks,
)
from aptum_api.modules.commons.models import Degree, Language, LanguageLevel
from aptum_api.modules.companies.models import Company
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.skills.models import Skill

_OWNED = {"cascade": "all, delete-orphan", "passive_deletes": True}


class Profile(TimestampMixin, Base):
    """Root of the CV. Every CV table hangs from here. A user has one or more profiles, each with
    its own CV, and exactly one of them is the default."""

    __tablename__ = "profiles"
    __table_args__ = (
        in_values_check("work_authorization", WorkAuthorization),
        array_values_check("work_preferences", WorkPreference),
        UniqueConstraint("user_id", "name", name="uq_profiles_user_id_name"),
        Index("uq_profiles_user_id_default", "user_id", unique=True, postgresql_where=text("is_default")),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4, server_default=text("gen_random_uuid()"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), server_default=func.now()
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(
        String(60), default=DEFAULT_PROFILE_NAME, server_default=DEFAULT_PROFILE_NAME
    )
    is_default: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    first_name: Mapped[str | None] = mapped_column(String(120), default=None)
    last_name: Mapped[str | None] = mapped_column(String(120), default=None)
    headline: Mapped[str | None] = mapped_column(String(255), default=None)
    summary: Mapped[str | None] = mapped_column(Text, default=None)
    phone: Mapped[str | None] = mapped_column(String(40), default=None)
    contact_email: Mapped[str | None] = mapped_column(String(255), default=None)
    based_in: Mapped[str | None] = mapped_column(String(2), default=None)
    preferred_template: Mapped[str | None] = mapped_column(String(40), default=None)
    links: Mapped[list[dict]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"))
    work_authorization: Mapped[str | None] = mapped_column(String(32), default=None)
    work_authorization_country: Mapped[str | None] = mapped_column(String(2), default=None)
    available_immediately: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    work_preferences: Mapped[list[str]] = mapped_column(
        ARRAY(String(16)), default=list, server_default=text("'{}'")
    )
    timezone_label: Mapped[str | None] = mapped_column(String(16), default=None)
    embedding: Mapped[list[float] | None] = mapped_column(Vector(EMBEDDING_DIM), nullable=True)

    experiences: Mapped[list["Experience"]] = relationship(
        back_populates="profile",
        order_by="Experience.start_date.desc()",
        **_OWNED,
    )
    educations: Mapped[list["Education"]] = relationship(
        back_populates="profile",
        order_by="Education.end_year.desc().nulls_first()",
        **_OWNED,
    )
    languages: Mapped[list["ProfileLanguage"]] = relationship(
        back_populates="profile",
        order_by="(ProfileLanguage.level_rank.desc(), ProfileLanguage.language_code)",
        **_OWNED,
    )
    skills: Mapped[list["ProfileSkill"]] = relationship(
        back_populates="profile", order_by="ProfileSkill.id", **_OWNED
    )
    certifications: Mapped[list["Certification"]] = relationship(
        back_populates="profile", **_OWNED
    )
    projects: Mapped[list["Project"]] = relationship(back_populates="profile", **_OWNED)


class ProfileLanguage(Base):
    __tablename__ = "profile_languages"
    __table_args__ = (UniqueConstraint("profile_id", "language_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[UUID] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"))
    language_code: Mapped[str] = mapped_column(String(2), ForeignKey("languages.code"))
    proficiency: Mapped[str] = mapped_column(String(8), ForeignKey("language_levels.code"))
    is_active: Mapped[bool] = mapped_column(default=True, server_default=true())
    level_rank: Mapped[int] = column_property(
        select(LanguageLevel.rank).where(LanguageLevel.code == proficiency).scalar_subquery()
    )

    profile: Mapped["Profile"] = relationship(back_populates="languages")
    language: Mapped[Language] = relationship(lazy="joined")


class ProfileSkill(Base):
    __tablename__ = "profile_skills"
    __table_args__ = (UniqueConstraint("profile_id", "skill_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[UUID] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"))
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="RESTRICT"), index=True)
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("skill_categories.id", ondelete="SET NULL"), index=True, default=None
    )
    position: Mapped[int] = mapped_column(Integer, default=0)

    profile: Mapped["Profile"] = relationship(back_populates="skills")
    skill: Mapped["Skill"] = relationship(lazy="joined")
    category: Mapped["SkillCategory | None"] = relationship(lazy="joined")


class Experience(TimestampMixin, Base):
    """One position. `employer` is who hires; `client` is where the work happens, when
    hiring goes through a consultancy (e.g. employer NTT Data, client Banco BCP)."""

    __tablename__ = "experiences"
    __table_args__ = (
        date_range_check(),
        CheckConstraint("is_current = (end_date IS NULL)", name="is_current_matches_end_date"),
        *month_precision_checks("start_date", "end_date"),
        Index("ix_experiences_profile_id_start_date", "profile_id", "start_date"),
        in_values_check("area", ExperienceArea),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[UUID] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"))
    position: Mapped[str] = mapped_column(String(255))
    employer_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id", ondelete="RESTRICT"), index=True
    )
    client_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id", ondelete="RESTRICT"), index=True, default=None
    )
    employment_type: Mapped[EmploymentType | None] = mapped_column(
        Enum(EmploymentType, name="employment_type"), default=None
    )
    work_mode: Mapped[WorkMode | None] = mapped_column(Enum(WorkMode, name="work_mode"), default=None)
    location_city: Mapped[str | None] = mapped_column(String(120), default=None)
    location_country_code: Mapped[str | None] = mapped_column(String(2), default=None)
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date, default=None)
    is_current: Mapped[bool] = mapped_column(default=False)
    is_active: Mapped[bool] = mapped_column(default=True, server_default=true())
    description: Mapped[str | None] = mapped_column(Text, default=None)
    area: Mapped[str | None] = mapped_column(String(16), default=None)

    profile: Mapped["Profile"] = relationship(back_populates="experiences")
    employer: Mapped["Company"] = relationship(foreign_keys=[employer_id], lazy="joined")
    client: Mapped["Company | None"] = relationship(foreign_keys=[client_id], lazy="joined")
    functions: Mapped[list["ExperienceFunction"]] = relationship(
        back_populates="experience", order_by="ExperienceFunction.id", **_OWNED
    )
    skills: Mapped[list["Skill"]] = relationship(secondary="experience_skills")


class ExperienceFunction(Base):
    """One bullet of "functions in company"."""

    __tablename__ = "experience_functions"

    id: Mapped[int] = mapped_column(primary_key=True)
    experience_id: Mapped[int] = mapped_column(
        ForeignKey("experiences.id", ondelete="CASCADE"), index=True
    )
    description: Mapped[str] = mapped_column(Text)

    experience: Mapped["Experience"] = relationship(back_populates="functions")


class ExperienceSkill(Base):
    __tablename__ = "experience_skills"

    experience_id: Mapped[int] = mapped_column(
        ForeignKey("experiences.id", ondelete="CASCADE"), primary_key=True
    )
    skill_id: Mapped[int] = mapped_column(
        ForeignKey("skills.id", ondelete="RESTRICT"), primary_key=True, index=True
    )


class Education(TimestampMixin, Base):
    __tablename__ = "educations"
    __table_args__ = (
        CheckConstraint(
            "start_year IS NULL OR end_year IS NULL OR end_year >= start_year", name="year_range"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[UUID] = mapped_column(
        ForeignKey("profiles.id", ondelete="CASCADE"), index=True
    )
    institution: Mapped[str] = mapped_column(String(255))
    degree_id: Mapped[int] = mapped_column(ForeignKey("degrees.id", ondelete="RESTRICT"), index=True)
    field_of_study: Mapped[str | None] = mapped_column(String(255), default=None)
    location_city: Mapped[str | None] = mapped_column(String(120), default=None)
    location_country_code: Mapped[str | None] = mapped_column(String(2), default=None)
    start_year: Mapped[int | None] = mapped_column(SmallInteger, default=None)
    end_year: Mapped[int | None] = mapped_column(SmallInteger, default=None)
    is_active: Mapped[bool] = mapped_column(default=True, server_default=true())

    profile: Mapped["Profile"] = relationship(back_populates="educations")
    degree: Mapped[Degree] = relationship(lazy="joined")


class Certification(TimestampMixin, Base):
    __tablename__ = "certifications"
    __table_args__ = (
        date_range_check("issue_date", "expiration_date"),
        *month_precision_checks("issue_date", "expiration_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[UUID] = mapped_column(
        ForeignKey("profiles.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(255))
    issuing_organization: Mapped[str] = mapped_column(String(255))
    issue_date: Mapped[date | None] = mapped_column(Date, default=None)
    expiration_date: Mapped[date | None] = mapped_column(Date, default=None)
    credential_id: Mapped[str | None] = mapped_column(String(255), default=None)
    credential_url: Mapped[str | None] = mapped_column(String(500), default=None)
    show_credential_url: Mapped[bool] = mapped_column(default=True, server_default=true())
    is_active: Mapped[bool] = mapped_column(default=True, server_default=true())

    profile: Mapped["Profile"] = relationship(back_populates="certifications")


class Project(TimestampMixin, Base):
    __tablename__ = "projects"
    __table_args__ = (date_range_check(), *month_precision_checks("start_date", "end_date"))

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[UUID] = mapped_column(
        ForeignKey("profiles.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(Text, default=None)
    url: Mapped[str | None] = mapped_column(String(500), default=None)
    show_url: Mapped[bool] = mapped_column(default=True, server_default=true())
    is_active: Mapped[bool] = mapped_column(default=True, server_default=true())
    start_date: Mapped[date | None] = mapped_column(Date, default=None)
    end_date: Mapped[date | None] = mapped_column(Date, default=None)

    profile: Mapped["Profile"] = relationship(back_populates="projects")
