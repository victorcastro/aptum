"""The backup file, and what the client sends and gets to restore it.

The file has its own schemas on purpose: a change in the rest of the API must not change the format of
the files people already keep. Raise FORMAT_VERSION only when old files stop being readable.
"""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

from aptum_api.common.constants import MAX_PROFILES_PER_USER
from aptum_api.common.enums import (
    EmploymentType,
    ExperienceArea,
    WorkAuthorization,
    WorkMode,
)
from aptum_api.common.types import (
    CountryCode,
    LanguageCode,
    RichText,
    RichTextLine,
    YearMonth,
)
from aptum_api.common.utils import slugify
from aptum_api.modules.profile.schemas import (
    HttpUrlStr,
    LanguageLevelCode,
    ProfileLinks,
    ProfileName,
    TimezoneLabel,
    WorkPreferences,
    Year,
)
from aptum_api.modules.skill_categories.schemas import CategoryName

BACKUP_FORMAT = "aptum-backup"
FORMAT_VERSION = 1
MAX_ROWS = 1000


def _check_skill_name(value: str) -> str:
    if not slugify(value):
        raise ValueError("Skill name must contain letters or numbers")
    return value


Text40 = Annotated[str, Field(max_length=40)]
Text120 = Annotated[str, Field(max_length=120)]
Text255 = Annotated[str, Field(max_length=255)]
SkillName = Annotated[str, Field(min_length=1, max_length=120), AfterValidator(_check_skill_name)]
SkillNames = Annotated[list[SkillName], Field(max_length=MAX_ROWS)]


def _check_order(start, end) -> None:
    if start is not None and end is not None and end < start:
        raise ValueError("The end must not be before the start")


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class BackupCompany(_Strict):
    name: Text255
    industry: Text120 | None
    city: Text120 | None
    country_code: CountryCode | None
    website: Text255 | None
    is_consultancy: bool


class BackupExperience(_Strict):
    position: Text255
    employer: BackupCompany
    client: BackupCompany | None
    employment_type: EmploymentType | None
    work_mode: WorkMode | None
    location_city: Text120 | None
    location_country_code: CountryCode | None
    start_date: YearMonth
    end_date: YearMonth | None
    is_active: bool
    description: RichText | None
    area: ExperienceArea | None
    functions: Annotated[list[RichTextLine], Field(max_length=MAX_ROWS)]
    skills: SkillNames

    @model_validator(mode="after")
    def _validate(self):
        _check_order(self.start_date, self.end_date)
        return self


class BackupEducation(_Strict):
    institution: Text255
    degree: Text120
    field_of_study: Text255 | None
    location_city: Text120 | None
    location_country_code: CountryCode | None
    start_year: Year | None
    end_year: Year | None
    is_active: bool

    @model_validator(mode="after")
    def _validate(self):
        _check_order(self.start_year, self.end_year)
        return self


class BackupSkillGroup(_Strict):
    name: CategoryName
    skills: SkillNames


class BackupLanguage(_Strict):
    language_code: LanguageCode
    proficiency: LanguageLevelCode
    is_active: bool


class BackupCertification(_Strict):
    name: Text255
    issuing_organization: Text255
    issue_date: YearMonth | None
    expiration_date: YearMonth | None
    credential_id: Text255 | None
    credential_url: HttpUrlStr | None
    show_credential_url: bool
    is_active: bool

    @model_validator(mode="after")
    def _validate(self):
        _check_order(self.issue_date, self.expiration_date)
        return self


class BackupProject(_Strict):
    name: Text255
    description: RichText | None
    url: HttpUrlStr | None
    show_url: bool
    start_date: YearMonth | None
    end_date: YearMonth | None
    is_active: bool

    @model_validator(mode="after")
    def _validate(self):
        _check_order(self.start_date, self.end_date)
        return self


class BackupProfileFields(_Strict):
    """The columns of the profile itself, copied as they are."""

    first_name: Text120 | None
    last_name: Text120 | None
    headline: Text255 | None
    summary: RichText | None
    phone: Text40 | None
    contact_email: Text255 | None
    based_in: CountryCode | None
    timezone_label: TimezoneLabel
    preferred_template: Text40 | None
    links: ProfileLinks
    work_authorization: WorkAuthorization | None
    work_authorization_country: CountryCode | None
    available_immediately: bool
    work_preferences: WorkPreferences


class BackupProfile(BackupProfileFields):
    name: ProfileName
    is_default: bool
    experiences: Annotated[list[BackupExperience], Field(max_length=MAX_ROWS)]
    educations: Annotated[list[BackupEducation], Field(max_length=MAX_ROWS)]
    skill_groups: Annotated[
        list[BackupSkillGroup], Field(max_length=MAX_ROWS, description="In the order the CV prints them.")
    ]
    other_skills: Annotated[SkillNames, Field(description="Skills without a group.")]
    languages: Annotated[list[BackupLanguage], Field(max_length=MAX_ROWS)]
    certifications: Annotated[list[BackupCertification], Field(max_length=MAX_ROWS)]
    projects: Annotated[list[BackupProject], Field(max_length=MAX_ROWS)]

    @model_validator(mode="after")
    def _validate(self):
        names = [group.name for group in self.skill_groups]
        if len(names) != len(set(names)):
            raise ValueError("Skill group names must be unique")
        codes = [language.language_code for language in self.languages]
        if len(codes) != len(set(codes)):
            raise ValueError("Languages must be unique")
        return self


class BackupFile(_Strict):
    """Companies, skills and degrees go by name: their ids change from one installation to another."""

    format: Literal["aptum-backup"]
    format_version: Literal[1]
    exported_at: datetime
    api_version: Text40
    profiles: Annotated[list[BackupProfile], Field(min_length=1, max_length=MAX_PROFILES_PER_USER)]


class BackupExportRequest(BaseModel):
    profile_ids: Annotated[list[UUID], Field(min_length=1, max_length=MAX_PROFILES_PER_USER)]


class SkillMatch(BaseModel):
    """A skill of the file that becomes one with another name, because the catalog sees them as equal."""

    name: str
    becomes: str


class BackupProfilePreview(BaseModel):
    index: int = Field(description="Position of the profile in the file.")
    name: str
    headline: str | None
    experiences: int
    educations: int
    skills: int
    languages: int
    certifications: int
    projects: int
    same_name_profile_id: UUID | None = Field(description="The caller's profile with the same name.")
    suggested_action: Literal["add", "replace", "skip"]
    suggested_name: str = Field(description="Free name to add it with.")
    suggested_profile_id: UUID | None = Field(description="Profile to replace when `suggested_action` is `replace`.")
    missing_degrees: list[str] = Field(description="Degrees that need an equivalent from the catalog.")
    skill_matches: list[SkillMatch]


class BackupPreview(BaseModel):
    profiles: list[BackupProfilePreview]


class RestoreChoice(BaseModel):
    index: int = Field(ge=0, description="Position of the profile in the file.")
    action: Literal["add", "replace"]
    name: ProfileName
    replace_profile_id: UUID | None = Field(default=None, description="Required to `replace`; null to `add`.")

    @model_validator(mode="after")
    def _validate(self):
        if (self.action == "replace") != (self.replace_profile_id is not None):
            raise ValueError("replace_profile_id is required to replace a profile, and only then")
        return self


class BackupRestoreRequest(BaseModel):
    backup: BackupFile
    profiles: Annotated[
        list[RestoreChoice],
        Field(min_length=1, max_length=MAX_PROFILES_PER_USER, description="Profiles left out are not restored."),
    ]
    degrees: dict[str, int] = Field(
        default_factory=dict, description="Catalog degree id for each of the `missing_degrees`, by name."
    )
