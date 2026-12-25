"""Populate the local DB with test users of every role, each with a CV, and data to try what each
role can do.

    uv run python -m aptum_api.db.seed_demo [--reset] [--pdf cv.pdf]

Local development only: it refuses to run with ENVIRONMENT=production. Idempotent: rows are looked up
by email, slug or normalized name before being created, so it can run again at any time.

Every user gets a demo CV. A profile that already has CV data is kept as is, unless --reset
replaces it. The CVs of user@ and admin@ are below; the others are in `demo_cvs.py`.

- user@aptum.test (user): a full CV and three profiles: the default, "Full Stack" and "Tech Lead".
- moderator@aptum.test (moderator): catalog rows to moderate. Skills with typos or duplicates
  ("Pyhton", "ReactJS"), a misspelled industry ("Bankng"), and companies created by the user:
  "Acme Startup" (unused: the user may edit it, a moderator may delete it) and "BCP" (used by
  the user's CV: the user gets 403 on edit, a moderator may edit it).
- editor@aptum.test (catalog_editor, a custom role): may only fix skills and industries. To delete
  the role from /admin/roles, give this user another one first (409 otherwise).
- admin@aptum.test (admin): "BCP" duplicates "Banco de Credito del Peru" and is in use, to
  merge. Has a second profile, "Engineering Manager". The role changes made here are already in
  the audit log.
- candidate@aptum.test and inactive@aptum.test (user): to change roles and status. candidate@ has
  two profiles; inactive@ is deactivated, with a single profile and its CV half done.

Runs the roles sync first, as the container does on start, so permissions and system roles exist.
The language, language level and degree catalogs come from the migrations: run
`uv run python -m aptum_api.db.prepare` first (the seeder stops with a message when they are empty).

Everyone signs in with the password in `DEMO_PASSWORD` below. A user who already has a password keeps
it, unless --reset.
"""

import argparse
from dataclasses import dataclass
from datetime import date

from sqlalchemy.orm import Session

from aptum_api.common.constants import MAX_PROFILES_PER_USER
from aptum_api.common.enums import (
    EmploymentType,
    ExperienceArea,
    UserRole,
    WorkAuthorization,
    WorkMode,
    WorkPreference,
)
from aptum_api.common.utils import normalize_name, slugify
from aptum_api.core.config import get_settings
from aptum_api.db.demo_cvs import DEMO_CVS, EXTRA_PROFILES
from aptum_api.db.session import SessionLocal
from aptum_api.modules.auth.passwords import hash_password
from aptum_api.modules.commons.models import Degree, Language, LanguageLevel
from aptum_api.modules.companies.models import Industry
from aptum_api.modules.cv.pdf import render_cv_pdf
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
from aptum_api.modules.profile.profiles_service import ProfilesService
from aptum_api.modules.profile.repository import ProfileRepository
from aptum_api.modules.profile.schemas import ProfileCreate
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.roles.sync import sync as sync_roles
from aptum_api.modules.setup.write_cv import (
    get_degree,
    get_or_create_company,
    get_or_create_skill,
    write_cv,
)
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.skills.models import Skill
from aptum_api.modules.users.admin_service import UserAdminService
from aptum_api.modules.users.models import User
from aptum_api.modules.users.repository import UserRepository
from aptum_api.modules.users.service import UserService


@dataclass(frozen=True)
class SeedUser:
    role: str
    email: str
    first_name: str
    last_name: str
    headline: str
    is_active: bool = True


DEMO_PASSWORD = "aptum-local-demo"

ROLE_USERS = (
    SeedUser(UserRole.admin, "admin@aptum.test", "Lucia Fernanda", "Vargas Salazar", "Platform Admin"),
    SeedUser(UserRole.moderator, "moderator@aptum.test", "Mateo Alejandro", "Rojas Quispe", "Catalog Moderator"),
    SeedUser(UserRole.user, "user@aptum.test", "Ana Maria", "Torres Delgado", "Senior Backend Engineer"),
)  # fmt: skip

CUSTOM_ROLE = ("catalog_editor", "Fixes skills and industries", ("industry:manage", "skill:update_any"))

EXTRA_USERS = (
    SeedUser(CUSTOM_ROLE[0], "editor@aptum.test", "Valeria Ines", "Quispe Luna", "Taxonomy Specialist"),
    SeedUser(UserRole.user, "candidate@aptum.test", "Diego Sebastian", "Paredes Huaman", "Data Engineer"),
    SeedUser(UserRole.user, "inactive@aptum.test", "Sofia Valentina", "Mendoza Rios", "QA Engineer", is_active=False),
)


_DEMO_CATEGORIES = {
    "Python": "Backend",
    "FastAPI": "Backend",
    "Java": "Backend",
    "PostgreSQL": "Backend",
    "Docker": "Cloud & DevOps",
    "AWS": "Cloud & DevOps",
    "Terraform": "Cloud & DevOps",
    "Kubernetes": "Cloud & DevOps",
}


_DEMO_CATEGORY_ORDER = ("Backend", "Cloud & DevOps")


def _profile_skill(db: Session, profile: Profile, skill: Skill, **fields) -> ProfileSkill:
    """A demo profile skill in one of the profile's own categories, created on first use;
    `Other` (no category) when the demo does not name one."""
    name = _DEMO_CATEGORIES.get(skill.name)
    if name is None:
        return ProfileSkill(skill_id=skill.id, category_id=None, **fields)
    category = (
        db.query(SkillCategory)
        .filter(SkillCategory.profile_id == profile.id, SkillCategory.name == name)
        .first()
    )
    if category is None:
        category = SkillCategory(profile_id=profile.id, name=name, position=_DEMO_CATEGORY_ORDER.index(name) + 1)
        db.add(category)
        db.flush()
    return ProfileSkill(skill_id=skill.id, category_id=category.id, **fields)


def _industry(db: Session, name: str) -> Industry:
    slug = slugify(name)
    industry = db.query(Industry).filter(Industry.slug == slug).first()
    if industry is None:
        industry = Industry(name=name, slug=slug)
        db.add(industry)
        db.flush()
    return industry


def _user(db: Session, seed_user: SeedUser, reset: bool) -> User:
    """Find by email, else create it with its profile."""
    user = UserRepository(db).get_by_email(seed_user.email)
    if user is None:
        role = RoleRepository(db).get_by_name(UserRole.user)
        user, _ = UserService(db).add(seed_user.email, role, None)
        db.flush()
    if user.password_hash is None or reset:
        user.password_hash, user.must_change_password = hash_password(DEMO_PASSWORD), False
    profiles = ProfileRepository(db)
    profile = profiles.get_by_user_id(user.id) or profiles.create(user.id)
    profile.first_name = profile.first_name or seed_user.first_name
    profile.last_name = profile.last_name or seed_user.last_name
    profile.headline = profile.headline or seed_user.headline
    db.commit()
    return user


def seed_users(db: Session, reset: bool) -> dict[str, User]:
    """Every seed user, by email. Roles go through the audited operator path (an entry only on a
    change); `is_active` is set directly, as a fixture."""
    admin = UserAdminService(db)
    seeded = {}
    for seed_user in (*ROLE_USERS, *EXTRA_USERS):
        user = _user(db, seed_user, reset)
        user = admin.set_role_by_operator(user.email, seed_user.role)
        if user.is_active != seed_user.is_active:
            user.is_active = seed_user.is_active
            db.commit()
        seeded[user.email] = user
    return seeded


def seed_custom_role(db: Session) -> None:
    """An example custom role, left untouched once it exists."""
    roles = RoleRepository(db)
    name, description, codes = CUSTOM_ROLE
    if roles.get_by_name(name) is None:
        roles.create(name, description, roles.get_permissions(codes))
        db.commit()


def seed_catalog(db: Session, user: User) -> None:
    """Rows for the moderator to fix. "BCP" is created with the demo CV, which uses it."""
    get_or_create_skill(db, "Pyhton", created_by=user.id)
    get_or_create_skill(db, "ReactJS", created_by=user.id)
    _industry(db, "Bankng")
    get_or_create_company(db, "Acme Startup", "Software Development", created_by=user.id)
    db.commit()


def _has_data(profile: Profile) -> bool:
    return any(
        (
            profile.experiences,
            profile.educations,
            profile.skills,
            profile.languages,
            profile.certifications,
            profile.projects,
        )
    )


def _clear_cv(db: Session, profile: Profile) -> None:
    for collection in (
        profile.experiences,
        profile.educations,
        profile.skills,
        profile.languages,
        profile.certifications,
        profile.projects,
    ):
        collection.clear()
    db.flush()


def seed_demo_cv(db: Session, user: User, reset: bool) -> Profile | None:
    """The demo CV on the user's profile. None (nothing touched) when it already has CV data
    and `reset` is false."""
    profile = ProfileRepository(db).get_by_user_id(user.id)
    if _has_data(profile):
        if not reset:
            return None
        _clear_cv(db, profile)

    ntt = get_or_create_company(db, "NTT Data", "Information Technology and Services", consultancy=True)
    get_or_create_company(db, "Banco de Credito del Peru", "Banking")
    bcp = get_or_create_company(db, "BCP", "Banking", created_by=user.id)
    rappi = get_or_create_company(db, "Rappi", "Software Development")
    globant = get_or_create_company(db, "Globant", "Information Technology and Services", consultancy=True)
    interbank = get_or_create_company(db, "Interbank", "Banking")
    culqi = get_or_create_company(db, "Culqi", "Software Development")
    telefonica = get_or_create_company(db, "Telefonica del Peru", "Information Technology and Services")

    python, fastapi, postgres, docker, aws, react, java, redis, kafka = (
        get_or_create_skill(db, "Python"),
        get_or_create_skill(db, "FastAPI"),
        get_or_create_skill(db, "PostgreSQL"),
        get_or_create_skill(db, "Docker"),
        get_or_create_skill(db, "AWS"),
        get_or_create_skill(db, "React"),
        get_or_create_skill(db, "Java"),
        get_or_create_skill(db, "Redis"),
        get_or_create_skill(db, "Kafka"),
    )

    profile.summary = (
        "Backend engineer with 8 years of experience building APIs and data platforms for "
        "banking and e-commerce. Focused on clean architecture, observability and mentoring.\n\n"
        "I have led the design of payment and onboarding services that handle millions of requests "
        "a day, cutting p95 latency by 40% and incident volume by half through tracing, structured "
        "logging and clear service boundaries. I am comfortable owning a system end to end, from "
        "the data model and the API contract to deployment, monitoring and on-call.\n\n"
        "Outside delivery work I mentor mid-level engineers, run code review and design review "
        "sessions, and write the documentation and runbooks that let new teammates ship in their "
        "first week. I enjoy working with product and data teams to turn ambiguous problems into "
        "simple, reliable and well-tested solutions."
    )
    profile.phone = "+51 999 888 777"
    profile.contact_email = "ana.torres@example.com"
    profile.based_in = "PE"
    profile.timezone_label = "PET"
    profile.preferred_template = "modern"
    profile.links = [
        {"kind": "linkedin", "label": "LinkedIn", "url": "https://linkedin.com/in/ana-torres-demo", "visible": True},
        {"kind": "github", "label": "GitHub", "url": "https://github.com/ana-torres-demo", "visible": True},
    ]
    profile.work_authorization = WorkAuthorization.requires_sponsorship
    profile.work_authorization_country = "CA"
    profile.available_immediately = True
    profile.work_preferences = [WorkPreference.remote, WorkPreference.relocation]

    profile.experiences = [
        Experience(
            position="Senior Backend Engineer",
            employer_id=ntt.id,
            client_id=bcp.id,
            employment_type=EmploymentType.full_time,
            work_mode=WorkMode.hybrid,
            location_city="Lima",
            location_country_code="PE",
            start_date=date(2022, 3, 1),
            end_date=None,
            is_current=True,
            area=ExperienceArea.backend,
            description="Payments platform for a leading retail bank.",
            functions=[
                ExperienceFunction(description="Designed FastAPI services handling 2M transactions per day."),
                ExperienceFunction(description="Cut p95 latency by 40% with query tuning and caching."),
                ExperienceFunction(description="Mentored 4 engineers and led code reviews."),
            ],
            skills=[python, fastapi, postgres, docker],
        ),
        Experience(
            position="Software Engineer",
            employer_id=globant.id,
            client_id=interbank.id,
            employment_type=EmploymentType.full_time,
            work_mode=WorkMode.hybrid,
            location_city="Lima",
            location_country_code="PE",
            start_date=date(2020, 9, 1),
            end_date=date(2022, 2, 1),
            is_current=False,
            area=ExperienceArea.backend,
            description="Digital banking backend for a Peruvian bank.",
            functions=[
                ExperienceFunction(description="Built event-driven services with Kafka and Java."),
                ExperienceFunction(description="Introduced contract tests that removed release regressions."),
            ],
            skills=[java, kafka, postgres],
        ),
        Experience(
            position="Backend Developer",
            employer_id=rappi.id,
            employment_type=EmploymentType.full_time,
            work_mode=WorkMode.remote,
            location_city="Lima",
            location_country_code="PE",
            start_date=date(2018, 6, 1),
            end_date=date(2020, 8, 1),
            is_current=False,
            area=ExperienceArea.backend,
            description="Delivery and order tracking platform for a Latin American super app.",
            functions=[
                ExperienceFunction(description="Built the order tracking API used by 5 countries."),
                ExperienceFunction(description="Migrated services to AWS with Docker and CI/CD."),
                ExperienceFunction(description="Added Redis caching that halved database load."),
            ],
            skills=[python, aws, docker, redis],
        ),
        Experience(
            position="Full Stack Developer",
            employer_id=culqi.id,
            employment_type=EmploymentType.part_time,
            work_mode=WorkMode.onsite,
            location_city="Lima",
            location_country_code="PE",
            start_date=date(2017, 1, 1),
            end_date=date(2018, 5, 1),
            is_current=False,
            area=ExperienceArea.other,
            description="Payment gateway for online merchants.",
            functions=[
                ExperienceFunction(description="Developed merchant dashboard screens in React."),
                ExperienceFunction(description="Implemented REST endpoints for payment reports."),
            ],
            skills=[python, react, postgres],
        ),
        Experience(
            position="Software Developer Intern",
            employer_id=telefonica.id,
            employment_type=EmploymentType.internship,
            work_mode=WorkMode.onsite,
            location_city="Lima",
            location_country_code="PE",
            start_date=date(2016, 1, 1),
            end_date=date(2016, 12, 1),
            is_current=False,
            area=ExperienceArea.other,
            description="Internal tooling and billing support for the largest telecom operator in Peru.",
            functions=[
                ExperienceFunction(description="Automated internal reports with Python scripts."),
                ExperienceFunction(description="Fixed defects in a customer billing tool."),
            ],
            skills=[python, java],
        ),
    ]
    profile.educations = [
        Education(
            institution="Universidad Nacional de Ingenieria",
            location_city="Lima",
            location_country_code="PE",
            degree=get_degree(db, "Bachelor of Science"),
            field_of_study="Computer Science",
            start_year=2013,
            end_year=2018,
        ),
        Education(
            institution="Universidad del Pacifico",
            location_city="Lima",
            location_country_code="PE",
            degree=get_degree(db, "Postgraduate Diploma"),
            field_of_study="Data Engineering",
            start_year=2021,
            end_year=2022,
        ),
    ]
    profile.skills = [
        _profile_skill(db, profile, python),
        _profile_skill(db, profile, fastapi),
        _profile_skill(db, profile, postgres),
        _profile_skill(db, profile, docker),
        _profile_skill(db, profile, aws),
        _profile_skill(db, profile, java),
        _profile_skill(db, profile, kafka),
        _profile_skill(db, profile, redis),
        _profile_skill(db, profile, react),
    ]
    profile.languages = [
        ProfileLanguage(language_code="es", proficiency="Native"),
        ProfileLanguage(language_code="en", proficiency="C1"),
        ProfileLanguage(language_code="pt", proficiency="B1"),
    ]
    profile.certifications = [
        Certification(
            name="AWS Certified Developer - Associate",
            issuing_organization="Amazon Web Services",
            issue_date=date(2023, 5, 1),
            expiration_date=date(2026, 5, 1),
            credential_id="AWS-DEV-ASSOC-2023-0001",
            credential_url="https://www.credly.com/badges/aws-certified-developer-associate",
        ),
        Certification(
            name="Certified Kubernetes Application Developer (CKAD)",
            issuing_organization="The Linux Foundation",
            issue_date=date(2024, 3, 1),
            expiration_date=date(2027, 3, 1),
            credential_id="LF-CKAD-2024-0002",
            credential_url="https://www.credly.com/badges/ckad",
        ),
        Certification(
            name="Professional Scrum Master I",
            issuing_organization="Scrum.org",
            issue_date=date(2022, 9, 1),
            credential_id="PSM-I-2022-0003",
            show_credential_url=False,
        ),
    ]
    profile.projects = [
        Project(
            name="Aptum API",
            description="Open CV platform with matching by industry and skills.",
            url="https://github.com/ana-torres-demo/aptum-api",
            start_date=date(2025, 1, 1),
        ),
        Project(
            name="Pagos Lite",
            description="Open-source payments gateway client for Peruvian wallets, with retries and webhooks.",
            url="https://github.com/ana-torres-demo/pagos-lite",
            start_date=date(2023, 6, 1),
            end_date=date(2024, 8, 1),
        ),
    ]
    db.commit()
    db.refresh(profile)
    return profile


def seed_admin_cv(db: Session, user: User, reset: bool) -> Profile | None:
    """A complete made-up CV for the admin user. None (nothing touched) when it already has CV
    data and `reset` is false."""
    profile = ProfileRepository(db).get_by_user_id(user.id)
    if _has_data(profile):
        if not reset:
            return None
        _clear_cv(db, profile)

    globant = get_or_create_company(db, "Globant", "Information Technology and Services", consultancy=True)
    mercadolibre = get_or_create_company(db, "Mercado Libre", "Software Development")
    bbva = get_or_create_company(db, "BBVA Peru", "Banking")
    scotiabank = get_or_create_company(db, "Scotiabank", "Banking")

    python, fastapi, postgres, docker, aws, react, java, kafka = (
        get_or_create_skill(db, "Python"),
        get_or_create_skill(db, "FastAPI"),
        get_or_create_skill(db, "PostgreSQL"),
        get_or_create_skill(db, "Docker"),
        get_or_create_skill(db, "AWS"),
        get_or_create_skill(db, "React"),
        get_or_create_skill(db, "Java"),
        get_or_create_skill(db, "Kafka"),
    )
    terraform, kubernetes = get_or_create_skill(db, "Terraform"), get_or_create_skill(db, "Kubernetes")

    profile.summary = (
        "Platform engineer and technical lead with 12 years of experience running cloud infrastructure, "
        "developer platforms and data pipelines for fintech and e-commerce. Focused on reliability, "
        "cost control and growing engineering teams.\n\n"
        "I have built and run multi-region Kubernetes and Terraform platforms serving dozens of "
        "product teams, reaching 99.95% availability while lowering the monthly cloud bill by 30% "
        "through right-sizing, autoscaling and reserved capacity. I introduced self-service "
        "pipelines, golden paths and SLO-based alerting that reduced lead time from days to hours.\n\n"
        "As a technical lead I have hired and grown teams of up to ten engineers, set the "
        "engineering roadmap with product and finance, and coached people into senior and staff "
        "roles. I value blameless postmortems, written decisions and pragmatic architecture that "
        "the whole team can operate."
    )
    profile.phone = "+51 987 654 321"
    profile.contact_email = "lucia.vargas@example.com"
    profile.based_in = "PE"
    profile.links = [
        {"kind": "linkedin", "label": "LinkedIn", "url": "https://linkedin.com/in/lucia-vargas-demo", "visible": True},
        {"kind": "github", "label": "GitHub", "url": "https://github.com/lucia-vargas-demo", "visible": True},
        {"kind": "portfolio", "label": "Portfolio", "url": "https://lucia-vargas.example.dev", "visible": False},
    ]
    profile.work_authorization = WorkAuthorization.authorized
    profile.work_authorization_country = "PE"

    profile.experiences = [
        Experience(
            position="Platform Lead",
            employer_id=globant.id,
            client_id=scotiabank.id,
            employment_type=EmploymentType.full_time,
            work_mode=WorkMode.remote,
            location_city="Arequipa",
            location_country_code="PE",
            start_date=date(2021, 2, 1),
            end_date=None,
            is_current=True,
            area=ExperienceArea.other,
            description="Internal developer platform for a regional bank.",
            functions=[
                ExperienceFunction(description="Led a team of 6 engineers building a Kubernetes-based platform."),
                ExperienceFunction(description="Cut cloud spend by 28% with right-sizing and reserved capacity."),
                ExperienceFunction(description="Reduced deploy time from 45 to 8 minutes with Terraform and CI/CD."),
            ],
            skills=[aws, terraform, kubernetes, docker, python],
        ),
        Experience(
            position="Senior DevOps Engineer",
            employer_id=mercadolibre.id,
            employment_type=EmploymentType.full_time,
            work_mode=WorkMode.hybrid,
            location_city="Lima",
            location_country_code="PE",
            start_date=date(2017, 8, 1),
            end_date=date(2021, 1, 1),
            is_current=False,
            area=ExperienceArea.other,
            functions=[
                ExperienceFunction(description="Ran the CI/CD pipelines of 40 services with 99.95% uptime."),
                ExperienceFunction(description="Built observability dashboards that cut incident time by 35%."),
                ExperienceFunction(description="Migrated 12 services from VMs to containers."),
            ],
            skills=[aws, docker, kubernetes, python],
        ),
        Experience(
            position="Backend Developer",
            employer_id=bbva.id,
            employment_type=EmploymentType.full_time,
            work_mode=WorkMode.onsite,
            location_city="Lima",
            location_country_code="PE",
            start_date=date(2013, 3, 1),
            end_date=date(2017, 7, 1),
            is_current=False,
            area=ExperienceArea.backend,
            description="Core banking integrations and reporting.",
            functions=[
                ExperienceFunction(description="Built Java services for account statements used by 1M customers."),
                ExperienceFunction(description="Moved nightly batch jobs to Kafka streams."),
            ],
            skills=[java, kafka, postgres],
        ),
    ]
    profile.educations = [
        Education(
            institution="Universidad Catolica San Pablo",
            location_city="Arequipa",
            location_country_code="PE",
            degree=get_degree(db, "Bachelor of Science"),
            field_of_study="Systems Engineering",
            start_year=2007,
            end_year=2012,
        ),
        Education(
            institution="Pontificia Universidad Catolica del Peru",
            location_city="Lima",
            location_country_code="PE",
            degree=get_degree(db, "Postgraduate Diploma"),
            field_of_study="Cloud Architecture",
            start_year=2019,
            end_year=2020,
        ),
    ]
    profile.skills = [
        _profile_skill(db, profile, aws),
        _profile_skill(db, profile, terraform),
        _profile_skill(db, profile, kubernetes),
        _profile_skill(db, profile, docker),
        _profile_skill(db, profile, python),
        _profile_skill(db, profile, postgres),
        _profile_skill(db, profile, java),
        _profile_skill(db, profile, fastapi),
        _profile_skill(db, profile, react),
    ]
    profile.languages = [
        ProfileLanguage(language_code="es", proficiency="Native"),
        ProfileLanguage(language_code="en", proficiency="C2"),
        ProfileLanguage(language_code="fr", proficiency="A2", is_active=False),
    ]
    profile.certifications = [
        Certification(
            name="AWS Certified Solutions Architect - Professional",
            issuing_organization="Amazon Web Services",
            issue_date=date(2022, 11, 1),
            expiration_date=date(2025, 11, 1),
            credential_id="AWS-SAP-2022-0101",
            credential_url="https://www.credly.com/badges/aws-solutions-architect-professional",
        ),
        Certification(
            name="Certified Kubernetes Administrator (CKA)",
            issuing_organization="The Linux Foundation",
            issue_date=date(2021, 6, 1),
            expiration_date=date(2024, 6, 1),
            credential_id="LF-CKA-2021-0102",
            credential_url="https://www.credly.com/badges/cka",
        ),
        Certification(
            name="HashiCorp Certified: Terraform Associate",
            issuing_organization="HashiCorp",
            issue_date=date(2020, 9, 1),
            credential_id="HC-TF-2020-0103",
            show_credential_url=False,
        ),
    ]
    profile.projects = [
        Project(
            name="InfraKit",
            description="Open-source Terraform modules for secure AWS landing zones.",
            url="https://github.com/lucia-vargas-demo/infrakit",
            start_date=date(2022, 1, 1),
        ),
        Project(
            name="CostLens",
            description="CLI that reports idle cloud resources and estimates monthly savings.",
            url="https://github.com/lucia-vargas-demo/costlens",
            start_date=date(2023, 3, 1),
            end_date=date(2024, 2, 1),
            show_url=False,
        ),
    ]
    db.commit()
    db.refresh(profile)
    return profile


def seed_cv(db: Session, user: User, cv: dict, reset: bool) -> bool:
    """A CV of `demo_cvs.py` on the user's default profile. False (nothing touched) when it already
    has CV data and `reset` is false."""
    profile = ProfileRepository(db).get_by_user_id(user.id)
    if _has_data(profile):
        if not reset:
            return False
        _clear_cv(db, profile)
    write_cv(db, profile, cv)
    db.commit()
    return True


def seed_extra_profile(db: Session, user: User, extra: dict, reset: bool) -> bool:
    """An additional profile: a copy of the default one with another headline and summary. False when
    it is kept: it exists and `reset` is false, it is now the default, or the account is full."""
    service = ProfilesService(db)
    profiles = service.list_for(user.id)
    existing = next((p for p in profiles if normalize_name(p.name) == normalize_name(extra["name"])), None)
    if existing is not None:
        if not reset or existing.is_default:
            return False
        service.delete(user.id, existing.id)
    elif len(profiles) >= MAX_PROFILES_PER_USER:
        return False
    profile = service.create(user.id, ProfileCreate(name=extra["name"], source_profile_id=profiles[0].id))
    profile.headline, profile.summary = extra["headline"], extra["summary"]
    for experience in profile.experiences:
        if experience.position in extra["hidden"]:
            experience.is_active = False
    db.commit()
    return True


def check_catalogs(db: Session) -> None:
    """The catalogs the demo CV points to are seeded by the migrations, not by this script."""
    empty = [
        name
        for name, model in (("languages", Language), ("language_levels", LanguageLevel), ("degrees", Degree))
        if db.query(model).first() is None
    ]
    if empty:
        raise SystemExit(f"Empty catalogs: {', '.join(empty)}. Run `uv run python -m aptum_api.db.prepare` first.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reset", action="store_true", help="Replace the demo CV, extra profiles and password of every demo user")
    parser.add_argument("--pdf", metavar="PATH", help="Also write the CV of user@aptum.test to this file")
    args = parser.parse_args()

    if get_settings().is_production:
        raise SystemExit("The developer seeder does not run with ENVIRONMENT=production")

    with SessionLocal() as db:
        check_catalogs(db)
        for line in sync_roles(db):
            print(f"roles sync: {line}")
        seed_custom_role(db)
        users = seed_users(db, args.reset)
        for user in users.values():
            state = "active" if user.is_active else "inactive"
            print(f"user_id={user.id} {user.email} role={user.role_name} {state}")
        cv_user = users["user@aptum.test"]
        seed_catalog(db, cv_user)
        profile = seed_demo_cv(db, cv_user, args.reset)
        if profile is None:
            profile = ProfileRepository(db).get_by_user_id(cv_user.id)
            print("Demo CV already there (pass --reset to replace it)")
        else:
            print(f"Seeded demo CV for user_id={cv_user.id} (profile_id={profile.id})")
        admin_profile = seed_admin_cv(db, users["admin@aptum.test"], args.reset)
        print("Seeded demo CV for the admin" if admin_profile else "Admin demo CV already there")
        for email, cv in DEMO_CVS.items():
            print(f"{email}: {'seeded demo CV' if seed_cv(db, users[email], cv, args.reset) else 'CV already there'}")
        for email, extras in EXTRA_PROFILES.items():
            for extra in extras:
                created = seed_extra_profile(db, users[email], extra, args.reset)
                print(f"{email}: profile \"{extra['name']}\" {'created' if created else 'skipped (exists or no room)'}")
        if args.pdf:
            with open(args.pdf, "wb") as file:
                file.write(render_cv_pdf(profile))
            print(f"PDF written to {args.pdf}")


if __name__ == "__main__":
    main()
