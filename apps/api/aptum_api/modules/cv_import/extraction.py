from pydantic import BaseModel, ConfigDict


class _Extracted(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ExtractedExperience(_Extracted):
    position: str
    company: str | None
    city: str | None
    country_code: str | None
    start_year: int | None
    start_month: int | None
    end_year: int | None
    end_month: int | None
    is_current: bool
    description: str | None
    functions: list[str]
    skills: list[str]


class ExtractedEducation(_Extracted):
    institution: str
    degree: str | None
    degree_as_written: str | None
    field_of_study: str | None
    city: str | None
    country_code: str | None
    start_year: int | None
    end_year: int | None


class ExtractedSkillGroup(_Extracted):
    name: str | None
    skills: list[str]


class ExtractedLanguage(_Extracted):
    language_code: str
    proficiency: str | None


class ExtractedCertification(_Extracted):
    name: str
    issuing_organization: str | None
    issue_year: int | None
    issue_month: int | None
    credential_url: str | None


class ExtractedProject(_Extracted):
    name: str
    description: str | None
    url: str | None


class ExtractedCV(_Extracted):
    first_name: str | None
    last_name: str | None
    headline: str | None
    summary: str | None
    phone: str | None
    contact_email: str | None
    country_code: str | None
    links: list[str]
    experiences: list[ExtractedExperience]
    educations: list[ExtractedEducation]
    skill_groups: list[ExtractedSkillGroup]
    languages: list[ExtractedLanguage]
    certifications: list[ExtractedCertification]
    projects: list[ExtractedProject]
