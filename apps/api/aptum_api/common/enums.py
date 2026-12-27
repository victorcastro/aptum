from enum import StrEnum


class AiProvider(StrEnum):
    openai = "openai"
    anthropic = "anthropic"
    google = "google"
    deepseek = "deepseek"


class WorkMode(StrEnum):
    remote = "remote"
    onsite = "onsite"
    hybrid = "hybrid"


class WorkPreference(StrEnum):
    remote = "remote"
    onsite = "onsite"
    hybrid = "hybrid"
    relocation = "relocation"


class EmploymentType(StrEnum):
    full_time = "full_time"
    part_time = "part_time"
    contract = "contract"
    freelance = "freelance"
    self_employed = "self_employed"
    internship = "internship"
    apprenticeship = "apprenticeship"
    temporary = "temporary"


class LinkKind(StrEnum):
    portfolio = "portfolio"
    linkedin = "linkedin"
    github = "github"
    other = "other"


class WorkAuthorization(StrEnum):
    authorized = "authorized"
    requires_sponsorship = "requires_sponsorship"


class UserRole(StrEnum):
    """Built-in (system) roles, always present in the `roles` table: `roles.sync` creates them.
    Admins may add custom roles there. `user` is the plain account; `admin` always holds
    every permission."""

    user = "user"
    moderator = "moderator"
    admin = "admin"


class ExperienceArea(StrEnum):
    """Used to compute per-area years of experience."""

    backend = "backend"
    frontend_web = "frontend_web"
    frontend_mobile = "frontend_mobile"
    fullstack = "fullstack"
    ai = "ai"
    other = "other"


class AuditEntity(StrEnum):
    company = "company"
    skill = "skill"
    industry = "industry"
    degree = "degree"
    user = "user"
    role = "role"


class AuditAction(StrEnum):
    company_update = "company.update"
    company_merge = "company.merge"
    company_delete = "company.delete"
    skill_update = "skill.update"
    industry_create = "industry.create"
    industry_update = "industry.update"
    degree_create = "degree.create"
    degree_update = "degree.update"
    degree_delete = "degree.delete"
    user_create = "user.create"
    user_password_change = "user.password_change"
    user_password_reset = "user.password_reset"
    user_role_change = "user.role_change"
    user_activate = "user.activate"
    user_deactivate = "user.deactivate"
    user_sessions_revoke = "user.sessions_revoke"
    role_create = "role.create"
    role_update = "role.update"
    role_delete = "role.delete"


class TextKind(StrEnum):
    summary = "summary"
    experience_description = "experience_description"
    responsibilities = "responsibilities"
    project_description = "project_description"


class TextLanguage(StrEnum):
    es = "es"
    en = "en"
