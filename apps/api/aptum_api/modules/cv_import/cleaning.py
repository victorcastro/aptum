import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlsplit

from pydantic import TypeAdapter, ValidationError

from aptum_api.common.countries import COUNTRIES
from aptum_api.common.types import Email
from aptum_api.common.utils import normalize_name, slugify
from aptum_api.modules.cv_import.extraction import (
    ExtractedCertification,
    ExtractedCV,
    ExtractedEducation,
    ExtractedExperience,
    ExtractedLanguage,
    ExtractedProject,
    ExtractedSkillGroup,
)
from aptum_api.modules.cv_import.grounding import SourceText
from aptum_api.modules.cvs.schemas import MAX_LINKS, HttpUrlStr
from aptum_api.modules.skill_categories.models import OTHER_LABEL

NAME_LIMIT = 255
PERSON_LIMIT = 120
CITY_LIMIT = 120
PHONE_LIMIT = 40
SKILL_LIMIT = 120
GROUP_LIMIT = 40
NOTICE_LIMIT = 120
FIRST_YEAR, LAST_YEAR = 1900, 2100

_EMAIL = TypeAdapter(Email)
_URL = TypeAdapter(HttpUrlStr)


@dataclass(frozen=True)
class Catalogs:
    degrees: list[str]
    languages: dict[str, str]
    levels: dict[str, str]


@dataclass
class CleanResult:
    cv: ExtractedCV
    problems: list[str]
    notices: list[str]


def clean_text(value: str | None, limit: int | None = None) -> str | None:
    lines = [" ".join(line.split()) for line in (value or "").splitlines()]
    text = "\n".join(lines).strip()
    text = "".join(char for char in text if char == "\n" or unicodedata.category(char)[0] != "C")
    return text[:limit].strip() or None


def clean_line(value: str | None, limit: int | None = None) -> str | None:
    text = clean_text(value)
    return clean_text(" ".join(text.split()), limit) if text else None


def clean_url(value: str | None) -> str | None:
    text = clean_line(value)
    if text is None:
        return None
    url = text if "://" in text else f"https://{text.lstrip('/')}"
    try:
        parts = urlsplit(_URL.validate_python(url))
    except (ValidationError, ValueError):
        return None
    return url if "." in (parts.hostname or "") and "@" not in parts.netloc else None


def _email(value: str | None) -> str | None:
    try:
        return _EMAIL.validate_python(clean_line(value) or "")
    except ValidationError:
        return None


def _country(value: str | None) -> str | None:
    code = (value or "").strip().upper()
    return code if code in COUNTRIES else None


def _year(value: int | None) -> int | None:
    return value if value is not None and FIRST_YEAR <= value <= LAST_YEAR else None


def _month(year: int | None, value: int | None) -> int | None:
    return value if year is not None and value is not None and 1 <= value <= 12 else None


def _from_catalog(value: str | None, names: list[str]) -> str | None:
    wanted = normalize_name(value or "")
    return next((name for name in names if normalize_name(name) == wanted), None)


def _level(value: str | None, levels: dict[str, str]) -> str | None:
    code = re.sub(r"\s*\(.*\)\s*$", "", value or "")
    return _from_catalog(code, list(levels))


def _bullet(value: str) -> str | None:
    return clean_line(re.sub(r"^\s*(?:[•·▪●◦]\s*|[-–*]\s+)", "", value))


@dataclass
class Cleaner:
    source: SourceText
    catalogs: Catalogs
    problems: list[str] = field(default_factory=list)
    notices: list[str] = field(default_factory=list)

    def clean(self, cv: ExtractedCV) -> ExtractedCV:
        return ExtractedCV(
            first_name=self._words(cv.first_name, "First name", PERSON_LIMIT),
            last_name=self._words(cv.last_name, "Last name", PERSON_LIMIT),
            headline=self._passage(clean_line(cv.headline, NAME_LIMIT), "Headline"),
            summary=self._passage(clean_text(cv.summary), "About"),
            phone=self._grounded(clean_line(cv.phone, PHONE_LIMIT), self.source.has_phone, "Phone"),
            contact_email=self._grounded(_email(cv.contact_email), self.source.has_email, "Email"),
            country_code=_country(cv.country_code),
            links=self._links(cv.links),
            experiences=self._each(self._experience, cv.experiences),
            educations=self._each(self._education, cv.educations),
            skill_groups=self._skill_groups(cv.skill_groups),
            languages=self._languages(cv.languages),
            certifications=self._each(self._certification, cv.certifications),
            projects=self._each(self._project, cv.projects),
        )

    @staticmethod
    def _each(clean: Callable[[Any], Any | None], rows: list[Any]) -> list[Any]:
        return [cleaned for row in rows if (cleaned := clean(row)) is not None]

    def _grounded[T](self, value: T | None, found: Callable[[T], bool], label: str) -> T | None:
        if value is None or found(value):
            return value
        self.problems.append(f'{label}: "{value}" is not in the text')
        shown = value if len(str(value)) <= NOTICE_LIMIT else f"{str(value)[:NOTICE_LIMIT]}…"
        self.notices.append(f'{label}: "{shown}" was left out because it is not in the file')
        return None

    def _words(self, value: str | None, label: str, limit: int) -> str | None:
        return self._grounded(clean_line(value, limit), self.source.has_words, label)

    def _passage(self, value: str | None, label: str) -> str | None:
        return self._grounded(value, self.source.has_passage, label)

    def _grounded_year(self, value: int | None, label: str) -> int | None:
        return self._grounded(_year(value), self.source.has_year, label)

    def _experience(self, row: ExtractedExperience) -> ExtractedExperience | None:
        position = self._words(row.position, "Position", NAME_LIMIT) or ""
        label = position or "Experience"
        start_year = self._grounded_year(row.start_year, f"{label}, start year")
        end_year = self._grounded_year(row.end_year, f"{label}, end year")
        company = self._grounded(clean_line(row.company, NAME_LIMIT), self.source.has_name, f"{label}, company")
        cleaned = ExtractedExperience(
            position=position,
            company=company,
            city=self._words(row.city, f"{label}, city", CITY_LIMIT),
            country_code=_country(row.country_code),
            start_year=start_year,
            start_month=_month(start_year, row.start_month),
            end_year=end_year,
            end_month=_month(end_year, row.end_month),
            is_current=row.is_current and _year(row.end_year) is None,
            description=self._passage(clean_text(row.description), f"{label}, description"),
            functions=self._each(lambda text: self._passage(_bullet(text), label), row.functions),
            skills=self._unique_skills(row.skills, {}),
        )
        return _without_reversed_end(cleaned) if position or company or cleaned.functions else None

    def _education(self, row: ExtractedEducation) -> ExtractedEducation | None:
        written = self._words(row.degree_as_written, "Degree", NAME_LIMIT)
        field_of_study = self._words(row.field_of_study, "Field of study", NAME_LIMIT)
        name = clean_line(row.institution, NAME_LIMIT)
        label = name or written or "Education"
        institution = self._grounded(name, self.source.has_name, "Institution")
        if not (institution or written or field_of_study):
            return None
        start_year = self._grounded_year(row.start_year, f"{label}, start year")
        end_year = self._grounded_year(row.end_year, f"{label}, end year")
        if start_year and end_year and end_year < start_year:
            start_year = None
            self.notices.append(f"{label}: the start year was left out because it is after the end year")
        return ExtractedEducation(
            institution=institution or "",
            degree=_from_catalog(row.degree, self.catalogs.degrees),
            degree_as_written=written,
            field_of_study=field_of_study,
            city=self._words(row.city, f"{label}, city", CITY_LIMIT),
            country_code=_country(row.country_code),
            start_year=start_year,
            end_year=end_year,
        )

    def _certification(self, row: ExtractedCertification) -> ExtractedCertification | None:
        name = self._words(row.name, "Certification", NAME_LIMIT)
        if name is None:
            return None
        issuer = clean_line(row.issuing_organization, NAME_LIMIT)
        year = self._grounded_year(row.issue_year, f"{name}, year")
        month = _month(year, row.issue_month)
        if year and month is None:
            self.notices.append(f"{name}: the year {year} was left out because the file does not give the month")
        return ExtractedCertification(
            name=name,
            issuing_organization=self._grounded(issuer, self.source.has_name, f"{name}, issuer"),
            issue_year=year if month else None,
            issue_month=month,
            credential_url=self._url(row.credential_url, name),
        )

    def _project(self, row: ExtractedProject) -> ExtractedProject | None:
        name = self._words(row.name, "Project", NAME_LIMIT)
        if name is None:
            return None
        description = self._passage(clean_text(row.description), f"{name}, description")
        return ExtractedProject(name=name, description=description, url=self._url(row.url, name))

    def _url(self, value: str | None, label: str) -> str | None:
        url = clean_url(value)
        if url is None and clean_line(value):
            self.notices.append(f"{label}: the link was left out because it is not a valid web address")
        return self._grounded(url, self.source.has_link, f"{label}, link")

    def _links(self, links: list[str]) -> list[str]:
        written = [link for link in links if not (clean_line(link) is None or _email(link))]
        urls = list(dict.fromkeys(url for link in written if (url := self._url(link, "Contact"))))
        if len(urls) > MAX_LINKS:
            self.notices.append(f"Only the first {MAX_LINKS} links were kept")
        return urls[:MAX_LINKS]

    def _languages(self, rows: list[ExtractedLanguage]) -> list[ExtractedLanguage]:
        found: dict[str, str | None] = {}
        for row in rows:
            code = row.language_code.strip().lower()
            if code not in self.catalogs.languages:
                self.notices.append("A language was left out because it is not in the list of languages")
                continue
            found[code] = found.get(code) or _level(row.proficiency, self.catalogs.levels)
        return [ExtractedLanguage(language_code=code, proficiency=level) for code, level in found.items()]

    def _skill_groups(self, groups: list[ExtractedSkillGroup]) -> list[ExtractedSkillGroup]:
        merged: dict[str | None, list[str]] = {}
        seen: dict[str, str] = {}
        for group in groups:
            name = clean_line(group.name, GROUP_LIMIT)
            key = None if name and normalize_name(name) == normalize_name(OTHER_LABEL) else name
            merged.setdefault(key, []).extend(self._unique_skills(group.skills, seen))
        return [ExtractedSkillGroup(name=name, skills=skills) for name, skills in merged.items() if skills]

    def _skill(self, value: str) -> str | None:
        name = clean_line(value)
        return self._grounded(name, self.source.has_words, "Skill") if name and slugify(name) else name

    def _unique_skills(self, skills: list[str], seen: dict[str, str]) -> list[str]:
        unique = []
        for skill in self._each(self._skill, skills):
            slug = slugify(skill)
            if not slug or len(skill) > SKILL_LIMIT or len(slug) > SKILL_LIMIT:
                self.notices.append(f'The skill "{skill[:GROUP_LIMIT]}" was left out because its name is not valid')
            elif slug not in seen:
                seen[slug] = skill
                unique.append(skill)
            elif normalize_name(seen[slug]) != normalize_name(skill):
                self.notices.append(f'The skill "{skill}" was left out because Aptum reads it as "{seen[slug]}"')
        return unique


def _without_reversed_end(row: ExtractedExperience) -> ExtractedExperience:
    if not (row.start_year and row.end_year):
        return row
    start = (row.start_year, row.start_month or 1)
    end = (row.end_year, row.end_month or 12)
    return row.model_copy(update={"end_year": None, "end_month": None}) if end < start else row


def clean_extraction(cv: ExtractedCV, source: str, catalogs: Catalogs) -> CleanResult:
    cleaner = Cleaner(SourceText(source), catalogs)
    cleaned = cleaner.clean(cv)
    return CleanResult(cleaned, cleaner.problems, list(dict.fromkeys(cleaner.notices)))
