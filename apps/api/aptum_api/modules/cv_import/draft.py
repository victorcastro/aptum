import re
from datetime import date
from typing import Any, TypedDict
from urllib.parse import urlsplit

from aptum_api.common.countries import country_name
from aptum_api.common.enums import LinkKind
from aptum_api.common.richtext import Run, to_markdown
from aptum_api.common.utils import clean_line
from aptum_api.core.exceptions import AptumError
from aptum_api.modules.cv_import.cleaning import (
    FIRST_YEAR,
    LAST_YEAR,
    Catalogs,
)
from aptum_api.modules.cv_import.extraction import (
    ExtractedCertification,
    ExtractedCV,
    ExtractedEducation,
    ExtractedExperience,
    ExtractedLanguage,
    ExtractedProject,
    ExtractedSkillGroup,
)
from aptum_api.modules.cv_import.schemas import ImportItem, ImportOption, ImportQuestion
from aptum_api.modules.cvs.schemas import CVLink

MONTHS = (
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
)
_KIND_HOSTS = {LinkKind.linkedin: "linkedin.com", LinkKind.github: "github.com"}
STILL_WORKING = ImportOption(value="current", label="I still work here")
_YEAR_MONTH = re.compile(r"([0-9]{4})-(0[1-9]|1[0-2])")


class CurrentName(TypedDict):
    first_name: str | None
    last_name: str | None


class Entry(TypedDict):
    item: dict[str, Any]
    questions: list[dict[str, Any]]
    data: dict[str, Any]


def _join(separator: str, *parts: str | None) -> str | None:
    return separator.join(part for part in parts if part) or None


def _entry(
    item_id: str,
    section: str,
    title: str,
    detail: str | None,
    data: dict[str, Any],
    questions: list[ImportQuestion] | None = None,
    replaces: str | None = None,
) -> Entry:
    item = ImportItem(id=item_id, section=section, title=title, detail=detail, replaces=replaces)
    return Entry(
        item=item.model_dump(),
        questions=[question.model_dump() for question in questions or []],
        data=data,
    )


def _question(
    item_id: str, field: str, text: str, reason: str, *, kind: str = "text", options: list[ImportOption] | None = None
) -> ImportQuestion:
    return ImportQuestion(
        id=f"{item_id}.{field}", item_id=item_id, kind=kind, text=text, reason=reason, options=options or []
    )


def _month_question(
    item_id: str, field: str, text: str, year: int | None, extra: list[ImportOption] | None = None
) -> ImportQuestion:
    if year is None:
        return _question(item_id, field, text, "The file does not give this date.", kind="month", options=extra)
    options = [
        ImportOption(value=f"{year}-{number:02d}", label=f"{name} {year}") for number, name in enumerate(MONTHS, start=1)
    ]
    reason = f"The file only gives the year, {year}."
    return _question(item_id, field, text, reason, kind="choice", options=options)


def _year_month(year: int | None, month: int | None) -> str | None:
    return f"{year}-{month:02d}" if year and month else None


def _shown_month(year: int | None, month: int | None) -> str | None:
    if not year:
        return None
    return f"{MONTHS[month - 1][:3]} {year}" if month else str(year)


def _place(city: str | None, country_code: str | None) -> str | None:
    return _join(", ", city, country_name(country_code))


def _name_entry(cv: ExtractedCV, current: CurrentName) -> list[Entry]:
    found = {"first_name": cv.first_name, "last_name": cv.last_name}
    fields = {key: value for key, value in found.items() if value}
    if not fields:
        return []
    merged = {**current, **fields}
    before = _join(" ", current["first_name"], current["last_name"])
    after = _join(" ", merged["first_name"], merged["last_name"])
    replaces = before if before != after else None
    return [_entry("name", "header", after or "", None, {"fields": fields}, replaces=replaces)]


def _link_kind(url: str) -> LinkKind:
    host = (urlsplit(url).hostname or "").lower()
    kinds = (kind for kind, domain in _KIND_HOSTS.items() if f".{host}".endswith(f".{domain}"))
    return next(kinds, LinkKind.other)


def _links(urls: list[str]) -> list[dict[str, Any]]:
    links, used = [], set()
    for url in urls:
        kind = _link_kind(url)
        links.append(CVLink(kind=LinkKind.other if kind in used else kind, url=url).model_dump(mode="json"))
        used.add(kind)
    return links


def _contact_entry(cv: ExtractedCV) -> list[Entry]:
    contact = {
        "phone": cv.phone,
        "contact_email": cv.contact_email,
        "based_in": cv.country_code,
        "links": _links(cv.links),
    }
    fields = {key: value for key, value in contact.items() if value}
    detail = _join("\n", cv.contact_email, cv.phone, country_name(cv.country_code), *cv.links)
    return [_entry("contact", "header", "Contact", detail, {"fields": fields})] if fields else []


def _header_entries(cv: ExtractedCV, current: CurrentName) -> list[Entry]:
    entries = _name_entry(cv, current)
    if cv.headline:
        entries.append(_entry("headline", "header", "Headline", cv.headline, {"fields": {"headline": cv.headline}}))
    entries += _contact_entry(cv)
    if cv.summary:
        entries.append(_entry("about", "header", "About", cv.summary, {"fields": {"summary": _rich(cv.summary)}}))
    return entries


def _experience_questions(item_id: str, row: ExtractedExperience) -> list[ImportQuestion]:
    job = row.position or row.company or "this job"
    questions = []
    if not row.position:
        reason = "The file does not give the position."
        questions.append(_question(item_id, "position", f"What was your position: {job}?", reason))
    if not row.company:
        reason = "The file does not give the company."
        questions.append(_question(item_id, "company", f"Which company did you work for: {job}?", reason))
    if not _year_month(row.start_year, row.start_month):
        questions.append(_month_question(item_id, "start", f"When did you start: {job}?", row.start_year))
    if not row.is_current and not _year_month(row.end_year, row.end_month):
        question = f"When did you finish: {job}?"
        questions.append(_month_question(item_id, "end", question, row.end_year, [STILL_WORKING]))
    return questions


def _period(row: ExtractedExperience) -> str | None:
    start = _shown_month(row.start_year, row.start_month)
    end = _shown_month(row.end_year, row.end_month)
    return _join(" to ", start, "present" if row.is_current else end)


def _experience_entry(item_id: str, row: ExtractedExperience) -> Entry:
    detail = _join(
        "\n",
        _join(" · ", row.company, _period(row), _place(row.city, row.country_code)),
        row.description,
        *(f"• {text}" for text in row.functions),
        f"Skills: {', '.join(row.skills)}" if row.skills else None,
    )
    data = row.model_dump(include={"position", "company", "city", "country_code", "description", "functions", "skills"})
    data["start"] = _year_month(row.start_year, row.start_month)
    data["end"] = _year_month(row.end_year, row.end_month)
    title = row.position or row.company or "Experience"
    return _entry(item_id, "experience", title, detail, data, _experience_questions(item_id, row))


def _degree_question(item_id: str, row: ExtractedEducation, degrees: list[str]) -> ImportQuestion:
    written = row.degree_as_written
    studies = _join(", ", written or row.field_of_study, row.institution)
    reason = f'The file says "{written}".' if written else "The file does not give the degree."
    options = [ImportOption(value=name, label=name) for name in degrees]
    text = f"Which degree is this: {studies}?"
    return _question(item_id, "degree", text, reason, kind="choice", options=options)


def _education_entry(item_id: str, row: ExtractedEducation, catalogs: Catalogs) -> Entry:
    degree = row.degree_as_written or row.degree or ""
    field = row.field_of_study or ""
    studies = degree if field.casefold() in degree.casefold() else _join(", ", degree, field)
    years = _join(" to ", *(str(year) for year in (row.start_year, row.end_year) if year))
    detail = _join("\n", studies, _join(" · ", years, _place(row.city, row.country_code)))
    questions = []
    if not row.institution:
        reason = "The file does not give the institution."
        questions.append(_question(item_id, "institution", f"Where did you study: {studies}?", reason))
    if not row.degree:
        questions.append(_degree_question(item_id, row, catalogs.degrees))
    data = row.model_dump(exclude={"degree_as_written"})
    return _entry(item_id, "education", row.institution or studies or "Education", detail, data, questions)


def _skills_entry(groups: list[ExtractedSkillGroup]) -> Entry:
    lines = [_join(": ", group.name, ", ".join(group.skills)) for group in groups]
    data = {"groups": [[group.name, group.skills] for group in groups]}
    return _entry("skills", "skills", "Skills", _join("\n", *lines), data)


def _level_question(item_id: str, language: str, levels: dict[str, str]) -> ImportQuestion:
    options = [
        ImportOption(value=code, label=code if code == name else f"{code}: {name}") for code, name in levels.items()
    ]
    text = f"What is your level of {language}?"
    reason = "The file does not give a level from A1 to C2, or native."
    return _question(item_id, "proficiency", text, reason, kind="choice", options=options)


def _language_entry(item_id: str, row: ExtractedLanguage, catalogs: Catalogs) -> Entry:
    name = catalogs.languages[row.language_code]
    questions = [] if row.proficiency else [_level_question(item_id, name, catalogs.levels)]
    return _entry(item_id, "languages", name, row.proficiency, row.model_dump(), questions)


def _certification_entry(item_id: str, row: ExtractedCertification) -> Entry:
    issued = _year_month(row.issue_year, row.issue_month)
    data = {
        "name": row.name,
        "issuer": row.issuing_organization,
        "issued": issued,
        "credential_url": row.credential_url,
    }
    detail = _join("\n", _join(" · ", row.issuing_organization, _shown_month(row.issue_year, row.issue_month)), row.credential_url)
    question = _question(item_id, "issuer", f"Who issued {row.name}?", "The file does not give the issuer.")
    questions = [] if row.issuing_organization else [question]
    return _entry(item_id, "certifications", row.name, detail, data, questions)


def _project_entry(item_id: str, row: ExtractedProject) -> Entry:
    return _entry(item_id, "projects", row.name, _join("\n", row.description, row.url), row.model_dump())


def prepare_entries(cv: ExtractedCV, current: CurrentName, catalogs: Catalogs) -> list[Entry]:
    return [
        *_header_entries(cv, current),
        *(_experience_entry(f"experience-{n}", row) for n, row in enumerate(cv.experiences, start=1)),
        *(_education_entry(f"education-{n}", row, catalogs) for n, row in enumerate(cv.educations, start=1)),
        *([_skills_entry(cv.skill_groups)] if cv.skill_groups else []),
        *(_language_entry(f"language-{row.language_code}", row, catalogs) for row in cv.languages),
        *(_certification_entry(f"certification-{n}", row) for n, row in enumerate(cv.certifications, start=1)),
        *(_project_entry(f"project-{n}", row) for n, row in enumerate(cv.projects, start=1)),
    ]


def _parse_answer(question: dict[str, Any], answer: str | None) -> str:
    value = clean_line(answer)
    if value is None:
        raise AptumError(f"Answer this question first: {question['text']}")
    if value in {option["value"] for option in question["options"]}:
        return value
    if question["kind"] == "choice":
        raise AptumError(f"Choose one of the options: {question['text']}")
    if question["kind"] == "month":
        match = _YEAR_MONTH.fullmatch(value)
        if match is None or not FIRST_YEAR <= int(match[1]) <= LAST_YEAR:
            raise AptumError(f"Enter the month as YYYY-MM: {question['text']}")
    return value


def _completed(entry: Entry, answers: dict[str, str]) -> dict[str, Any]:
    data = dict(entry["data"])
    for question in entry["questions"]:
        field = question["id"].rpartition(".")[2]
        answer = _parse_answer(question, answers.get(question["id"]))
        data[field] = None if answer == STILL_WORKING.value and question["kind"] == "month" else answer
    if data.get("start") and data.get("end") and data["end"] < data["start"]:
        raise AptumError(f"The end date is before the start date: {entry['item']['title']}")
    return data


def _chosen(entries: list[Entry], item_ids: list[str]) -> list[Entry]:
    return [entry for entry in entries if entry["item"]["id"] in set(item_ids)]


def check_selection(entries: list[Entry], item_ids: list[str], answers: dict[str, str]) -> None:
    if set(item_ids) - {entry["item"]["id"] for entry in entries}:
        raise AptumError("Some of the chosen items are not in this import")
    if set(answers) - {question["id"] for entry in entries for question in entry["questions"]}:
        raise AptumError("Some of the answers are not for a question of this import")
    for entry in _chosen(entries, item_ids):
        _completed(entry, answers)


def _rich(text: str | None) -> str | None:
    return to_markdown([Run(text)]) if text else None


def _first_day(value: str | None) -> date | None:
    return date.fromisoformat(f"{value}-01") if value else None


def _built_experience(data: dict[str, Any]) -> dict[str, Any]:
    return {
        "position": data["position"],
        "employer": (data["company"], None),
        "start_date": _first_day(data["start"]),
        "end_date": _first_day(data["end"]),
        "location_city": data["city"],
        "location_country_code": data["country_code"],
        "description": _rich(data["description"]),
        "functions": [_rich(text) for text in data["functions"]],
        "skills": data["skills"],
    }


def _built_education(data: dict[str, Any]) -> dict[str, Any]:
    fields = {key: data[key] for key in ("institution", "degree", "field_of_study", "start_year", "end_year")}
    return {**fields, "location_city": data["city"], "location_country_code": data["country_code"]}


def _built_certification(data: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": data["name"],
        "issuing_organization": data["issuer"],
        "issue_date": _first_day(data["issued"]),
        "credential_url": data["credential_url"],
    }


def build_content(entries: list[Entry], item_ids: list[str], answers: dict[str, str]) -> dict[str, Any]:
    sections: dict[str, list[dict[str, Any]]] = {}
    for entry in _chosen(entries, item_ids):
        sections.setdefault(entry["item"]["section"], []).append(_completed(entry, answers))
    return {
        "fields": {key: value for data in sections.get("header", []) for key, value in data["fields"].items()},
        "experiences": [_built_experience(data) for data in sections.get("experience", [])],
        "educations": [_built_education(data) for data in sections.get("education", [])],
        "skills": {name: skills for data in sections.get("skills", []) for name, skills in data["groups"]},
        "languages": sections.get("languages", []),
        "certifications": [_built_certification(data) for data in sections.get("certifications", [])],
        "projects": [{**data, "description": _rich(data["description"])} for data in sections.get("projects", [])],
    }
