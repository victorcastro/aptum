import re
from collections.abc import Callable, Iterable
from hashlib import sha256
from typing import TypedDict

from aptum_api.common.enums import TextLanguage
from aptum_api.common.figures import KnownFigures, unsupported_figures
from aptum_api.common.richtext import to_plain
from aptum_api.common.utils import clean_line, normalize_text
from aptum_api.modules.cv_export.ats.text import TextIndex
from aptum_api.modules.cv_review.content import CVContent, Passage, passages_of
from aptum_api.modules.cv_review.generation import (
    ProblemKind,
    QuotedProblem,
    QuotedStrength,
    RequirementMatch,
    SectionAnalysis,
)
from aptum_api.modules.cv_review.phrases import STOPWORDS
from aptum_api.modules.cv_review.schemas import (
    MAX_AI_FINDINGS,
    MAX_PRIORITIES,
    MAX_REQUIREMENTS,
    MAX_STRENGTHS,
    AnalysisSection,
    FindingCode,
    FindingField,
    FindingSeverity,
    FindingSource,
    Fit,
    RequirementStatus,
    ReviewFinding,
    ReviewSection,
)
from aptum_api.modules.cv_review.sections import entry_name
from aptum_api.modules.skills.categories import skill_terms

MAX_TITLE_LENGTH = 100
MAX_DETAIL_LENGTH = 320
MAX_STRENGTH_LENGTH = 240
MAX_SUMMARY_LENGTH = 700
MAX_REQUIREMENT_LENGTH = 80
MAX_NOT_SHOWN = 4
MIN_QUOTE_LENGTH = 2

CODES = {
    ProblemKind.vague: FindingCode.vague_text,
    ProblemKind.unclear: FindingCode.unclear_text,
    ProblemKind.off_target: FindingCode.off_target_text,
}
SEVERITIES = list(FindingSeverity)
SOURCES = list(FindingSource)
NOT_SHOWN = {
    TextLanguage.es: (
        "Tu CV no muestra: {}",
        "Si tienes experiencia con esto, cuéntalo donde lo hiciste o agrégalo a tus habilidades. Si no la tienes, no lo pongas.",
    ),
    TextLanguage.en: (
        "Your CV does not show: {}",
        "If you have experience with this, say it where you used it or add it to your skills. If you do not, leave it out.",
    ),
}
SUMMARIES = {
    TextLanguage.es: {
        Fit.high: "Tu CV muestra la mayoría de lo que suele pedir este puesto. Revisa las prioridades para mejorarlo.",
        Fit.medium: "Tu CV muestra una parte de lo que suele pedir este puesto. Empieza por las prioridades.",
        Fit.low: "Tu CV todavía muestra poco de lo que suele pedir este puesto. Empieza por las prioridades.",
        None: "Revisamos una parte de tu CV. Empieza por las prioridades.",
    },
    TextLanguage.en: {
        Fit.high: "Your CV shows most of what this role usually asks for. Check the priorities to improve it.",
        Fit.medium: "Your CV shows part of what this role usually asks for. Start with the priorities.",
        Fit.low: "Your CV still shows little of what this role usually asks for. Start with the priorities.",
        None: "We reviewed one part of your CV. Start with the priorities.",
    },
}

_URL = re.compile(r"https?://|www\.|\S@\S", re.IGNORECASE)
_MARKUP = re.compile(r"</?[a-z][^>]*>|`+|~~|^\s*(?:#{1,6}\s+|>\s+|[-*•·▪●]\s+|\d{1,2}[.)]\s+)", re.IGNORECASE)
_MARKDOWN_LINK = re.compile(r"\[([^\]]+)\]\([^)]*\)")
_ABOUT_THE_PERSON = re.compile(
    r"(?<!\w)(?:(?:tu|su|la|mi|por|de) edad|mayor de edad|estado civil|solter[oa]|casad[oa]|embaraz\w*|nacionalidad"
    r"|(?:tu|su) (?:genero|sexo|religion)"
    r"|(?:una|tu|la|sin|con|agrega|anade|incluye|pon) (?:foto|fotografia)(?: (?:tuya|personal|profesional|de perfil|de carne))"
    r"|(?:agrega|anade|incluye|pon|sin|falta) (?:una |tu |la )?(?:foto|fotografia)"
    r"|(?:hueco|vacio|brecha|laguna)s? (?:laboral\w*|en tu\w*|de tiempo|entre)"
    r"|(?:tiempo|periodos?|meses) sin (?:trabajar|empleo|trabajo)"
    r"|your age|years old|marital|married|pregnan\w*|nationality|your (?:gender|religion)"
    r"|(?:your|profile|personal) (?:photo|headshot|picture)|(?:add|include|missing|without) a (?:photo|headshot|picture)"
    r"|(?:employment|career|work|time) gaps?|gaps? (?:in|between)|unemployed)(?!\w)"
)
_MAYBE_ABOUT_THE_PERSON = re.compile(
    r"(?<!\w)(?:joven|hij[oa]s?|religion|discapacidad|genero|sexo|gender|children|disability)(?!\w)"
)


class Requirement(TypedDict):
    id: str
    text: str


class CheckedAnalysis(TypedDict):
    requirements: list[dict]
    strengths: list[dict]
    findings: list[dict]


def _plain(text: str, limit: int) -> str | None:
    line = clean_line(_MARKUP.sub("", to_plain(_MARKDOWN_LINK.sub(r"\1", clean_line(text) or ""))))
    if not line or len(line) <= limit:
        return line
    return f"{line[: limit - 1].rsplit(' ', 1)[0].rstrip(' ,;:.')}…"


class CVEvidence:
    def __init__(self, content: CVContent, language: TextLanguage) -> None:
        self.content = content
        self.language = language
        self.passages = passages_of(content)
        self.known = KnownFigures()
        self.names = [content.target_role]
        for passage in self.passages:
            self.known.add(passage.text)
            if passage.field in (FindingField.skills, FindingField.position, FindingField.name, FindingField.institution):
                self.names.append(passage.text)
        for job in content.jobs:
            self.known.add(job.company)
            self.names.append(job.company)
        self.known.add(" ; ".join(sorted(self._years())))
        self.known.add(content.target_role)
        own_text = " ".join([content.target_role or "", *(passage.text for passage in self.passages)])
        self._own_words = set(normalize_text(own_text).split())

    def _years(self) -> set[str]:
        content = self.content
        dates = [
            *(value for job in content.jobs for value in (job.start_date, job.end_date)),
            *(value for project in content.projects for value in (project.start_date, project.end_date)),
            *(value for row in content.certificates for value in (row.issue_date, row.expiration_date)),
        ]
        years = {str(value.year) for value in dates if value}
        return years | {str(year) for study in content.studies for year in (study.start_year, study.end_year) if year}

    def written(self, text: str, limit: int) -> str | None:
        line = _plain(text, limit)
        if not line or _URL.search(line) or self._is_about_the_person(normalize_text(line)):
            return None
        return None if unsupported_figures(line, self.known, self.language, names=self.names) else line

    def _is_about_the_person(self, text: str) -> bool:
        words = [match.group(0) for match in _MAYBE_ABOUT_THE_PERSON.finditer(text)]
        return _ABOUT_THE_PERSON.search(text) is not None or any(word not in self._own_words for word in words)

    def find_quote(self, quote: str, part: AnalysisSection, entry: str | None = None) -> tuple[Passage, str] | None:
        fragment = " ".join(to_plain(clean_line(quote) or "").split()).strip(" \"'“”«».…")
        if len(fragment) < MIN_QUOTE_LENGTH:
            return None
        pattern = re.compile(rf"(?<!\w){re.escape(fragment)}(?!\w)", re.IGNORECASE)
        for passage in self.passages:
            if passage.part != part or (entry and entry != entry_name(passage.section, passage.entry_id)):
                continue
            found = pattern.search(passage.text)
            if found:
                return passage, found.group(0)
        return None

    def mentions(self, requirement: str) -> bool:
        words = [word for word in normalize_text(requirement).split() if len(word) > 1 and word not in STOPWORDS]
        patterns = [re.compile(rf"(?<![\w]){_stem(word)}(?!\w)") for word in words]
        terms = skill_terms(requirement)
        return any(
            TextIndex(passage.text).find_any(terms)
            or bool(patterns) and all(pattern.search(normalize_text(passage.text)) for pattern in patterns)
            for passage in self.passages
        )


def _stem(word: str) -> str:
    if len(word) <= 5:
        return rf"{re.escape(word)}(?:e?s)?"
    return rf"{re.escape(word[: max(5, len(word) - 3)])}\w*"


def cleaned_requirements(texts: Iterable[str], evidence: CVEvidence) -> list[Requirement]:
    found: dict[str, str] = {}
    for text in texts:
        line = evidence.written(text, MAX_REQUIREMENT_LENGTH)
        if line:
            found.setdefault(normalize_text(line), line.rstrip("."))
    texts = [text for key, text in found.items() if key][:MAX_REQUIREMENTS]
    return [Requirement(id=f"r{number}", text=text) for number, text in enumerate(texts, 1)]


def _id(code: FindingCode, *parts: object) -> str:
    text = "|".join(str(part) for part in parts)
    return f"ai-{code}-{sha256(text.encode()).hexdigest()[:8]}"


_SAME_TEXT = {FindingField.description: FindingField.functions}


def _place(section: ReviewSection, entry_id: int | None, field: FindingField | None) -> tuple:
    return section, entry_id, _SAME_TEXT.get(field, field)


def _finding_of(
    problem: QuotedProblem, part: AnalysisSection, evidence: CVEvidence, taken: set[tuple]
) -> ReviewFinding | None:
    found = evidence.find_quote(problem.quote, part, problem.entry)
    title, detail = evidence.written(problem.title, MAX_TITLE_LENGTH), evidence.written(problem.detail, MAX_DETAIL_LENGTH)
    if found is None or not title or not detail:
        return None
    passage, quote = found
    if _place(passage.section, passage.entry_id, passage.field) in taken:
        return None
    code = CODES[problem.kind]
    return ReviewFinding(
        id=_id(code, passage.section, passage.entry_id, passage.field, quote),
        source=FindingSource.ai,
        code=code,
        severity=FindingSeverity(problem.severity),
        category=None,
        section=passage.section,
        entry_id=passage.entry_id,
        field=passage.field,
        text_kind=passage.text_kind,
        title=title,
        detail=detail,
        quote=quote,
        affects_score=False,
    )


def _not_shown(text: str, language: TextLanguage) -> ReviewFinding:
    title, detail = NOT_SHOWN[language]
    return ReviewFinding(
        id=_id(FindingCode.requirement_not_shown, normalize_text(text)),
        source=FindingSource.ai,
        code=FindingCode.requirement_not_shown,
        severity=FindingSeverity.suggestion,
        category=None,
        section=ReviewSection.skills,
        entry_id=None,
        field=FindingField.skills,
        text_kind=None,
        title=title.format(text),
        detail=detail,
        quote=None,
        affects_score=False,
    )


def _status(
    requirement: Requirement, matches: list[tuple[AnalysisSection, RequirementMatch]], evidence: CVEvidence
) -> RequirementStatus:
    proved = {
        match.status
        for part, match in matches
        if match.requirement == requirement["id"] and evidence.find_quote(match.quote, part)
    }
    if "shown" in proved:
        return RequirementStatus.shown
    if proved or evidence.mentions(requirement["text"]):
        return RequirementStatus.partial
    return RequirementStatus.missing


def _strengths(found: list[tuple[AnalysisSection, QuotedStrength]], evidence: CVEvidence) -> list[dict]:
    strengths: dict[str, dict] = {}
    for part, strength in found:
        quoted, text = evidence.find_quote(strength.quote, part), evidence.written(strength.text, MAX_STRENGTH_LENGTH)
        if quoted and text:
            strengths.setdefault(quoted[1].casefold(), {"text": text, "quote": quoted[1]})
    return list(strengths.values())[:MAX_STRENGTHS]


def _one_from_each[T](groups: list[list[T]]) -> list[T]:
    longest = max(map(len, groups), default=0)
    return [group[index] for index in range(longest) for group in groups if index < len(group)]


def checked_analysis(
    analyses: dict[AnalysisSection, SectionAnalysis],
    requirements: list[Requirement],
    rule_findings: list[ReviewFinding],
    evidence: CVEvidence,
    *,
    is_complete: bool,
) -> CheckedAnalysis:
    matches = [(part, match) for part, analysis in analyses.items() for match in analysis.matches]
    strengths = _one_from_each([[(part, item) for item in analysis.strengths] for part, analysis in analyses.items()])
    statuses = [(item["text"], _status(item, matches, evidence)) for item in requirements]
    taken = {_place(finding.section, finding.entry_id, finding.field) for finding in rule_findings}
    groups = [
        [finding for problem in analysis.problems if (finding := _finding_of(problem, part, evidence, taken))]
        for part, analysis in analyses.items()
    ]
    missing = [text for text, status in statuses if status == RequirementStatus.missing] if is_complete else []
    not_shown = [_not_shown(text, evidence.language) for text in missing[:MAX_NOT_SHOWN]]
    quoted = list({finding.id: finding for finding in _one_from_each(groups)}.values())
    quoted.sort(key=lambda finding: SEVERITIES.index(finding.severity))
    findings = quoted[: MAX_AI_FINDINGS - len(not_shown)] + not_shown
    return CheckedAnalysis(
        requirements=[{"text": text, "status": status.value} for text, status in statuses],
        strengths=_strengths(strengths, evidence),
        findings=[finding.model_dump(mode="json") for finding in findings],
    )


def fit_from_requirements(requirements: list[dict]) -> Fit:
    points = {RequirementStatus.shown: 2, RequirementStatus.partial: 1}
    share = sum(points.get(item["status"], 0) for item in requirements) / (2 * len(requirements))
    return Fit.high if share >= 0.7 else Fit.medium if share >= 0.35 else Fit.low


def reasonable_fit(fit: Fit, requirements: list[dict]) -> Fit:
    levels = [Fit.low, Fit.medium, Fit.high]
    calculated, proposed = levels.index(fit_from_requirements(requirements)), levels.index(fit)
    return levels[min(max(proposed, calculated - 1), calculated + 1)]


def in_order(findings: list[ReviewFinding]) -> list[ReviewFinding]:
    return sorted(findings, key=lambda finding: (SEVERITIES.index(finding.severity), SOURCES.index(finding.source)))


def final_priorities(chosen: Iterable[str], findings: list[ReviewFinding]) -> list[str]:
    known = {finding.id for finding in findings}
    errors = [finding.id for finding in findings if finding.severity == FindingSeverity.error]
    selected = [finding_id for finding_id in dict.fromkeys(chosen) if finding_id in known]
    selected = selected or [finding.id for finding in in_order(findings)]
    others = [finding_id for finding_id in selected if finding_id not in errors]
    return [*sorted(errors, key=_position_in(selected)), *others][: max(MAX_PRIORITIES, len(errors))]


def _position_in(ids: list[str]) -> Callable[[str], int]:
    return lambda finding_id: ids.index(finding_id) if finding_id in ids else len(ids)
