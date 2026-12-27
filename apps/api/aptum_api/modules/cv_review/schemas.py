from enum import StrEnum

from pydantic import BaseModel, Field

from aptum_api.common.enums import TextKind, TextLanguage

MAX_STRENGTHS = 4
MAX_REQUIREMENTS = 8
MAX_AI_FINDINGS = 10
MAX_PRIORITIES = 5


class ScoreLevel(StrEnum):
    strong = "strong"
    good = "good"
    fair = "fair"
    needs_work = "needs_work"


class ReviewCategory(StrEnum):
    evidence = "evidence"
    presentation = "presentation"
    background = "background"
    clarity = "clarity"


class FindingSource(StrEnum):
    rules = "rules"
    ai = "ai"


class FindingSeverity(StrEnum):
    error = "error"
    warning = "warning"
    suggestion = "suggestion"


class ReviewSection(StrEnum):
    header = "header"
    summary = "summary"
    experience = "experience"
    projects = "projects"
    education = "education"
    skills = "skills"
    languages = "languages"
    certifications = "certifications"


class FindingField(StrEnum):
    name = "name"
    contact = "contact"
    headline = "headline"
    summary = "summary"
    location = "location"
    links = "links"
    position = "position"
    description = "description"
    functions = "functions"
    skills = "skills"
    languages = "languages"
    start_date = "start_date"
    end_date = "end_date"
    issue_date = "issue_date"
    expiration_date = "expiration_date"
    work_mode = "work_mode"
    institution = "institution"
    field_of_study = "field_of_study"
    years = "years"


class FindingCode(StrEnum):
    missing_name = "missing_name"
    missing_contact = "missing_contact"
    missing_headline = "missing_headline"
    missing_summary = "missing_summary"
    short_summary = "short_summary"
    missing_location = "missing_location"
    missing_link = "missing_link"
    hidden_links = "hidden_links"
    missing_experience = "missing_experience"
    experience_without_details = "experience_without_details"
    experience_with_few_details = "experience_with_few_details"
    project_without_description = "project_without_description"
    project_with_short_description = "project_with_short_description"
    no_figures = "no_figures"
    missing_education = "missing_education"
    education_without_field = "education_without_field"
    education_without_years = "education_without_years"
    duplicate_education = "duplicate_education"
    missing_skills = "missing_skills"
    few_skills = "few_skills"
    skills_not_listed = "skills_not_listed"
    missing_languages = "missing_languages"
    missing_native_language = "missing_native_language"
    little_text = "little_text"
    filler_only = "filler_only"
    filler_phrase = "filler_phrase"
    repeated_bullet = "repeated_bullet"
    overstated_years = "overstated_years"
    impossible_start_date = "impossible_start_date"
    future_end_date = "future_end_date"
    impossible_issue_date = "impossible_issue_date"
    project_without_start_date = "project_without_start_date"
    experience_gap = "experience_gap"
    experience_overlap = "experience_overlap"
    missing_work_mode = "missing_work_mode"
    missing_work_location = "missing_work_location"
    experience_without_skills = "experience_without_skills"
    expired_certification = "expired_certification"
    certification_expires_soon = "certification_expires_soon"
    certification_without_date = "certification_without_date"
    vague_text = "vague_text"
    unclear_text = "unclear_text"
    off_target_text = "off_target_text"
    spelling = "spelling"
    requirement_not_shown = "requirement_not_shown"


class Fit(StrEnum):
    high = "high"
    medium = "medium"
    low = "low"


class RequirementStatus(StrEnum):
    shown = "shown"
    partial = "partial"
    missing = "missing"


class AnalysisSection(StrEnum):
    presentation = "presentation"
    experience = "experience"
    projects = "projects"
    background = "background"


class ReviewFinding(BaseModel):
    id: str = Field(description="Stable while the content it is about does not change.")
    source: FindingSource
    code: FindingCode
    severity: FindingSeverity
    category: ReviewCategory | None = Field(description="The part of the score it belongs to; null for AI findings.")
    section: ReviewSection
    entry_id: int | None = Field(description="The job, project, education or certification; null for the whole section.")
    field: FindingField | None
    text_kind: TextKind | None = Field(description="Set when `POST /cvs/current/text-improvements` can help.")
    title: str
    detail: str
    quote: str | None = Field(description="The text of the CV it is about, without format.")
    affects_score: bool


class ReviewCategoryScore(BaseModel):
    code: ReviewCategory
    score: int | None = Field(ge=0, le=100, description="Null when the CV is empty.")
    weight: int
    findings_count: int


class ReviewRead(BaseModel):
    score: int | None = Field(ge=0, le=100, description="Calculated by code only, never by AI. Null when the CV is empty.")
    level: ScoreLevel | None
    categories: list[ReviewCategoryScore]
    findings: list[ReviewFinding]
    target_role: str | None
    suggested_target_role: str | None = Field(description="The headline of the CV.")
    rules_version: str


class ReviewAnalysisCreate(BaseModel):
    language: TextLanguage = Field(description="Language of the texts that the AI writes.")


class ReviewStrength(BaseModel):
    text: str
    quote: str = Field(description="The text of the CV that supports it.")


class ReviewRequirement(BaseModel):
    text: str
    status: RequirementStatus


class ReviewAnalysisRead(BaseModel):
    fit: Fit | None = Field(
        description="How well the CV shows what the target role usually asks for, calculated by code from "
        "`requirements`. Null when a section failed and it could change the result."
    )
    summary: str
    strengths: list[ReviewStrength] = Field(max_length=MAX_STRENGTHS)
    requirements: list[ReviewRequirement] = Field(
        max_length=MAX_REQUIREMENTS, description="What the role usually asks for, according to the AI; not from a job offer."
    )
    findings: list[ReviewFinding] = Field(max_length=MAX_AI_FINDINGS, description="Only the findings of the AI.")
    priorities: list[str] = Field(
        description=f"Ids of findings, of the rules and of the AI, the most important first. At most {MAX_PRIORITIES}, "
        "unless the rules found more errors."
    )
    review: ReviewRead = Field(description="The review by rules when the analysis started.")
    notices: list[str]
    failed_sections: list[AnalysisSection]
