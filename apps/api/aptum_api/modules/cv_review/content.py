import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from unicodedata import normalize

from aptum_api.common.enums import TextKind
from aptum_api.common.richtext import to_plain
from aptum_api.modules.cv_review.schemas import (
    AnalysisSection,
    FindingField,
    ReviewSection,
)
from aptum_api.modules.cvs.models import CV

MAX_PASSAGE_LENGTH = 6000
WRITTEN_FIELDS = (FindingField.summary, FindingField.description, FindingField.functions)


@dataclass(frozen=True)
class Job:
    id: int
    position: str
    company: str
    start_date: date
    end_date: date | None
    description: str | None
    bullets: tuple[str, ...]
    skills: tuple[str, ...]
    has_work_mode: bool
    is_remote: bool
    has_location: bool
    area: str | None


@dataclass(frozen=True)
class Study:
    id: int
    degree: str
    institution: str
    field_of_study: str | None
    start_year: int | None
    end_year: int | None


@dataclass(frozen=True)
class Certificate:
    id: int
    name: str
    issuer: str
    issue_date: date | None
    expiration_date: date | None


@dataclass(frozen=True)
class PersonalProject:
    id: int
    name: str
    description: str | None
    start_date: date | None
    end_date: date | None


@dataclass(frozen=True)
class SpokenLanguage:
    name: str
    level: str


@dataclass(frozen=True)
class CVContent:
    first_name: str | None = None
    last_name: str | None = None
    headline: str | None = None
    target_role: str | None = None
    summary: str | None = None
    email: str | None = None
    phone: str | None = None
    has_location: bool = False
    links: int = 0
    visible_links: int = 0
    link_urls: tuple[str, ...] = ()
    jobs: tuple[Job, ...] = ()
    studies: tuple[Study, ...] = ()
    certificates: tuple[Certificate, ...] = ()
    projects: tuple[PersonalProject, ...] = ()
    skills: tuple[str, ...] = ()
    languages: tuple[SpokenLanguage, ...] = ()

    @property
    def is_empty(self) -> bool:
        return not any((
            self.headline, self.summary, self.email, self.phone, self.has_location, self.links, self.jobs,
            self.studies, self.certificates, self.projects, self.skills, self.languages,
        ))  # fmt: skip


@dataclass(frozen=True)
class Passage:
    part: AnalysisSection
    section: ReviewSection
    entry_id: int | None
    field: FindingField
    text: str
    text_kind: TextKind | None = None


def _text(value: str | None) -> str | None:
    return (value or "").strip() or None


def _is_shown(row) -> bool:
    return row.is_active is not False


def content_of(cv: CV) -> CVContent:
    links = [link for link in cv.links or [] if link.get("url")]
    jobs = sorted(filter(_is_shown, cv.experiences), key=lambda job: (job.start_date, job.id), reverse=True)
    return CVContent(
        first_name=_text(cv.first_name),
        last_name=_text(cv.last_name),
        headline=_text(cv.headline),
        target_role=_text(cv.target_role),
        summary=_text(cv.summary),
        email=_text(cv.contact_email),
        phone=_text(cv.phone),
        has_location=bool(_text(cv.based_in)),
        links=len(links),
        link_urls=tuple(link["url"] for link in links),
        visible_links=sum(link.get("visible", True) is not False for link in links),
        jobs=tuple(
            Job(
                id=job.id,
                position=job.position,
                company=(job.client or job.employer).name,
                start_date=job.start_date,
                end_date=job.end_date,
                description=_text(job.description),
                bullets=tuple(row.description for row in job.functions if _text(row.description)),
                skills=tuple(skill.name for skill in job.skills),
                has_work_mode=job.work_mode is not None,
                is_remote=job.work_mode == "remote",
                has_location=bool(_text(job.location_city) or _text(job.location_country_code)),
                area=job.area,
            )
            for job in jobs
        ),
        studies=tuple(
            Study(row.id, row.degree.name, row.institution, _text(row.field_of_study), row.start_year, row.end_year)
            for row in filter(_is_shown, cv.educations)
        ),
        certificates=tuple(
            Certificate(row.id, row.name, row.issuing_organization, row.issue_date, row.expiration_date)
            for row in sorted(filter(_is_shown, cv.certifications), key=lambda row: row.id)
        ),
        projects=tuple(
            PersonalProject(row.id, row.name, _text(row.description), row.start_date, row.end_date)
            for row in sorted(filter(_is_shown, cv.projects), key=lambda row: (row.position or 0, row.id))
        ),
        skills=tuple(row.skill.name for row in cv.skills),
        languages=tuple(SpokenLanguage(row.language.name, row.proficiency) for row in filter(_is_shown, cv.languages)),
    )


def _job_passages(job: Job) -> Iterator[Passage]:
    def passage(field: FindingField, text: str, kind: TextKind | None = None) -> Passage:
        return Passage(AnalysisSection.experience, ReviewSection.experience, job.id, field, text, kind)

    if job.description:
        yield passage(FindingField.description, job.description, TextKind.experience_description)
    for bullet in job.bullets:
        yield passage(FindingField.functions, bullet, TextKind.responsibilities)
    yield passage(FindingField.position, job.position)
    yield passage(FindingField.institution, job.company)
    for skill in job.skills:
        yield passage(FindingField.skills, skill)


def _project_passages(project: PersonalProject) -> Iterator[Passage]:
    place = AnalysisSection.projects, ReviewSection.projects, project.id
    if project.description:
        yield Passage(*place, FindingField.description, project.description, TextKind.project_description)
    yield Passage(*place, FindingField.name, project.name)


def _background_passages(content: CVContent) -> Iterator[Passage]:
    part = AnalysisSection.background
    for study in content.studies:
        place = part, ReviewSection.education, study.id
        if study.field_of_study:
            yield Passage(*place, FindingField.field_of_study, study.field_of_study)
        yield Passage(*place, FindingField.name, study.degree)
        yield Passage(*place, FindingField.institution, study.institution)
    for certificate in content.certificates:
        place = part, ReviewSection.certifications, certificate.id
        yield Passage(*place, FindingField.name, certificate.name)
        yield Passage(*place, FindingField.institution, certificate.issuer)
    for skill in content.skills:
        yield Passage(part, ReviewSection.skills, None, FindingField.skills, skill)
    for language in content.languages:
        text = f"{language.name} {language.level}"
        yield Passage(part, ReviewSection.languages, None, FindingField.languages, text)


def _raw_passages(content: CVContent) -> Iterator[Passage]:
    part = AnalysisSection.presentation
    if content.summary:
        yield Passage(part, ReviewSection.summary, None, FindingField.summary, content.summary, TextKind.summary)
    if content.headline:
        yield Passage(part, ReviewSection.header, None, FindingField.headline, content.headline)
    for job in content.jobs:
        yield from _job_passages(job)
    for project in content.projects:
        yield from _project_passages(project)
    yield from _background_passages(content)


def passages_of(content: CVContent) -> list[Passage]:
    return [
        Passage(raw.part, raw.section, raw.entry_id, raw.field, text, raw.text_kind)
        for raw in _raw_passages(content)
        if re.search(r"\w", text := " ".join(normalize("NFC", to_plain(raw.text[:MAX_PASSAGE_LENGTH])).split()))
    ]
