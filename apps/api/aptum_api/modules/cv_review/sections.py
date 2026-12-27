import re
from collections.abc import Callable
from datetime import date
from typing import Any

from aptum_api.common.richtext import to_plain
from aptum_api.modules.cv_review.content import MAX_PASSAGE_LENGTH, CVContent, Study
from aptum_api.modules.cv_review.schemas import AnalysisSection, ReviewSection

MAX_ENTRIES = 12
MAX_BULLETS = 25
MAX_NAMES = 80
LAST_PHONE_DIGITS = 7
HIDDEN = "[…]"

PARTS = {
    ReviewSection.header: AnalysisSection.presentation,
    ReviewSection.summary: AnalysisSection.presentation,
    ReviewSection.experience: AnalysisSection.experience,
    ReviewSection.projects: AnalysisSection.projects,
    ReviewSection.education: AnalysisSection.background,
    ReviewSection.certifications: AnalysisSection.background,
    ReviewSection.skills: AnalysisSection.background,
    ReviewSection.languages: AnalysisSection.background,
}
_ENTRY_NAMES = {
    ReviewSection.experience: "job",
    ReviewSection.projects: "project",
    ReviewSection.education: "studies",
    ReviewSection.certifications: "certification",
}
_CONTACT = re.compile(
    r"[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+"
    r"|(?:https?://|www\.)\S+"
    r"|(?<![\w.])(?:[a-z0-9-]+\.)+(?:com|net|org|io|dev|pe|es|me|app)(?:\.[a-z]{2})?/\S+"
    r"|(?<!\w)\+\d[\d ()-]{6,}\d",
    re.IGNORECASE,
)


def entry_name(section: ReviewSection, entry_id: int | None) -> str | None:
    return f"{_ENTRY_NAMES[section]}-{entry_id}" if entry_id is not None and section in _ENTRY_NAMES else None


def without_personal_data(content: CVContent) -> Callable[[str], str]:
    known = [r"\s+".join(map(re.escape, f"{content.first_name or ''} {content.last_name or ''}".split()))]
    if content.first_name and content.last_name:
        known += [re.escape(name) for name in (content.first_name, content.last_name) if " " in name.strip()]
    digits = re.findall(r"\d", content.phone or "")[-LAST_PHONE_DIGITS:]
    known += [rf"[\d+() .-]*{r'\D{0,3}'.join(digits)}"] if len(digits) == LAST_PHONE_DIGITS else []
    patterns = [re.compile(rf"(?<!\w){pattern}(?!\w)", re.IGNORECASE) for pattern in known if pattern]

    def hidden(text: str) -> str:
        text = _CONTACT.sub(HIDDEN, to_plain(text[:MAX_PASSAGE_LENGTH]))
        for pattern in patterns:
            text = pattern.sub(HIDDEN, text)
        return text

    return hidden


def _filled(data: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in data.items() if value not in (None, "", [], {})}


def _month(value) -> str | None:
    return value.strftime("%Y-%m") if value else None


def _status(study: Study, today: date) -> str | None:
    if study.end_year is None:
        return "in progress, or without an end year" if study.start_year else None
    if study.end_year == today.year:
        return "ends this year"
    return "finished" if study.end_year < today.year else "in progress"


def section_data(content: CVContent, part: AnalysisSection, today: date) -> dict[str, Any]:
    hidden = without_personal_data(content)

    def text(value: str | None) -> str | None:
        return hidden(value) if value else None

    if part == AnalysisSection.presentation:
        return _filled({"headline": text(content.headline), "summary": text(content.summary)})
    if part == AnalysisSection.experience:
        jobs = [
            _filled({
                "entry": entry_name(ReviewSection.experience, job.id),
                "position": text(job.position),
                "company": text(job.company),
                "start": _month(job.start_date),
                "end": _month(job.end_date) or "present",
                "description": text(job.description),
                "bullets": [hidden(bullet) for bullet in job.bullets[:MAX_BULLETS]],
                "skills": [hidden(skill) for skill in job.skills[:MAX_NAMES]],
            })
            for job in content.jobs[:MAX_ENTRIES]
        ]
        return _filled({"jobs": jobs})
    if part == AnalysisSection.projects:
        projects = [
            _filled({
                "entry": entry_name(ReviewSection.projects, project.id),
                "name": text(project.name),
                "description": text(project.description),
            })
            for project in content.projects[:MAX_ENTRIES]
        ]
        return _filled({"projects": projects})
    studies = [
        _filled({
            "entry": entry_name(ReviewSection.education, study.id),
            "degree": text(study.degree),
            "field_of_study": text(study.field_of_study),
            "institution": text(study.institution),
            "end_year": study.end_year,
            "status": _status(study, today),
        })
        for study in content.studies[:MAX_ENTRIES]
    ]
    certifications = [
        _filled({
            "entry": entry_name(ReviewSection.certifications, certificate.id),
            "name": text(certificate.name),
            "issuer": text(certificate.issuer),
        })
        for certificate in content.certificates[:MAX_ENTRIES]
    ]
    return _filled({
        "studies": studies,
        "certifications": certifications,
        "skills": [hidden(skill) for skill in content.skills[:MAX_NAMES]],
        "languages": [f"{language.name} {language.level}" for language in content.languages],
    })


def rest_of_cv(content: CVContent, part: AnalysisSection, today: date) -> dict[str, Any]:
    hidden = without_personal_data(content)
    jobs = [
        {
            "position": hidden(job.position),
            "years": f"{job.start_date.year} - {job.end_date.year if job.end_date else 'present'}",
        }
        for job in content.jobs[:MAX_ENTRIES]
    ]
    studies = [
        _filled({
            "title": hidden(", ".join(filter(None, (study.degree, study.field_of_study)))),
            "end_year": study.end_year,
            "status": _status(study, today),
        })
        for study in content.studies[:MAX_ENTRIES]
    ]
    return _filled({
        "jobs": jobs if part != AnalysisSection.experience else [],
        "studies": studies if part != AnalysisSection.background else [],
        "projects": [hidden(project.name) for project in content.projects[:MAX_ENTRIES]]
        if part != AnalysisSection.projects
        else [],
    })


def sections_with_content(content: CVContent, today: date) -> list[AnalysisSection]:
    return [part for part in AnalysisSection if section_data(content, part, today)]


def has_entries_left_out(content: CVContent) -> bool:
    entries = (content.jobs, content.projects, content.studies, content.certificates)
    return (
        any(len(group) > MAX_ENTRIES for group in entries)
        or any(len(job.bullets) > MAX_BULLETS for job in content.jobs)
        or len(content.skills) > MAX_NAMES
    )
