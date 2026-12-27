from datetime import date
from typing import Any

from aptum_api.common.richtext import to_plain
from aptum_api.modules.cv_review.content import MAX_PASSAGE_LENGTH, CVContent, Study
from aptum_api.modules.cv_review.schemas import AnalysisSection, ReviewSection

MAX_ENTRIES = 12
MAX_BULLETS = 25
MAX_NAMES = 80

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

def entry_name(section: ReviewSection, entry_id: int | None) -> str | None:
    return f"{_ENTRY_NAMES[section]}-{entry_id}" if entry_id is not None and section in _ENTRY_NAMES else None


def _plain(text: str) -> str:
    return to_plain(text[:MAX_PASSAGE_LENGTH])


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

    def text(value: str | None) -> str | None:
        return _plain(value) if value else None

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
                "bullets": [_plain(bullet) for bullet in job.bullets[:MAX_BULLETS]],
                "skills": [_plain(skill) for skill in job.skills[:MAX_NAMES]],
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
        "skills": [_plain(skill) for skill in content.skills[:MAX_NAMES]],
        "languages": [f"{language.name} {language.level}" for language in content.languages],
    })


def rest_of_cv(content: CVContent, part: AnalysisSection, today: date) -> dict[str, Any]:
    jobs = [
        {
            "position": _plain(job.position),
            "years": f"{job.start_date.year} - {job.end_date.year if job.end_date else 'present'}",
        }
        for job in content.jobs[:MAX_ENTRIES]
    ]
    studies = [
        _filled({
            "title": _plain(", ".join(filter(None, (study.degree, study.field_of_study)))),
            "end_year": study.end_year,
            "status": _status(study, today),
        })
        for study in content.studies[:MAX_ENTRIES]
    ]
    return _filled({
        "jobs": jobs if part != AnalysisSection.experience else [],
        "studies": studies if part != AnalysisSection.background else [],
        "projects": [_plain(project.name) for project in content.projects[:MAX_ENTRIES]]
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
