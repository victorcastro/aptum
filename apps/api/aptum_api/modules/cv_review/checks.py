import re
from collections.abc import Callable, Iterable
from hashlib import sha256
from typing import TypedDict

from aptum_api.common.enums import TextLanguage
from aptum_api.common.figures import KnownFigures, unsupported_figures
from aptum_api.common.richtext import to_plain
from aptum_api.common.utils import clean_line, normalize_text, strip_accents
from aptum_api.modules.cv_export.ats.text import TextIndex, are_similar
from aptum_api.modules.cv_review.content import CVContent, Passage, passages_of
from aptum_api.modules.cv_review.generation import (
    ProblemKind,
    QuotedField,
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

MAX_WRITTEN_LENGTH = 60
MAX_MISSPELLINGS = 6
MAX_SENTENCE_LENGTH = 160
SIMILAR_WORD = 0.5
SAME_STRENGTH = 0.6
HIGH_FIT = 0.65
MEDIUM_FIT = 0.35

FIELDS = {
    QuotedField.headline: FindingField.headline,
    QuotedField.summary: FindingField.summary,
    QuotedField.position: FindingField.position,
    QuotedField.description: FindingField.description,
    QuotedField.bullets: FindingField.functions,
    QuotedField.name: FindingField.name,
    QuotedField.field_of_study: FindingField.field_of_study,
}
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
SPELLING = {
    TextLanguage.es: ("Hay palabras por corregir", "Corrige la ortografía: {}."),
    TextLanguage.en: ("Some words need a correction", "Correct the spelling: {}."),
}
NEVER_A_PRIORITY = (FindingCode.experience_gap,)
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


_HARSH = re.compile(
    r"(?<!\w)(?:no (?:te )?(?:aporta|suma|sirve)n?(?: de)? nada|no sirven?|inutil(?:es)?"
    r"|(?:quitar?|eliminar?|borrar?|sacar?)(?:l[oa]s?| est[aeo]s?| es[aeo]s?)"
    r"|adds? nothing|useless|worthless|pointless|(?:remove|delete) (?:it|this|them|that))(?!\w)"
)
_HEADLINE = re.compile(r"(?<!\w)(?:titular|headline|presentate como|introduce yourself as|present yourself as)(?!\w)")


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
        self._cv_text = normalize_text(" ".join(passage.text for passage in self.passages))
        self._own_words = {*self._cv_text.split(), *normalize_text(content.target_role or "").split()}
        self._role_words = _words(content.target_role or "")
        self._has_had_the_role = any(_has_all(job.position, self._role_words) for job in content.jobs)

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
        if not line or _URL.search(line):
            return None
        plain = normalize_text(line)
        if self._is_about_the_person(plain) or _HARSH.search(plain) or self.declares_the_target_role(line):
            return None
        return None if unsupported_figures(line, self.known, self.language, names=self.names) else line

    def declares_the_target_role(self, text: str, *, is_headline: bool = False) -> bool:
        if self._has_had_the_role or not self._role_words:
            return False
        if not is_headline and not _HEADLINE.search(normalize_text(text)):
            return False
        ends = (self._role_words[0], self._role_words[-1])
        unknown = [word for word in ends if not _has_all(self._cv_text, [word])]
        return _has_all(text, self._role_words) or any(_has_all(text, [word]) for word in unknown)

    def _is_about_the_person(self, text: str) -> bool:
        words = [match.group(0) for match in _MAYBE_ABOUT_THE_PERSON.finditer(text)]
        return _ABOUT_THE_PERSON.search(text) is not None or any(word not in self._own_words for word in words)

    def find_quote(
        self, quote: str, part: AnalysisSection, entry: str | None = None, field: FindingField | None = None
    ) -> tuple[Passage, str] | None:
        fragment = " ".join(to_plain(clean_line(quote) or "").split()).strip(" \"'“”«».…")
        if len(fragment) < MIN_QUOTE_LENGTH:
            return None
        pattern = re.compile(rf"(?<!\w){re.escape(fragment)}(?!\w)", re.IGNORECASE)
        found = [
            (passage, match.group(0))
            for passage in self.passages
            if passage.part == part
            and (not entry or entry == entry_name(passage.section, passage.entry_id))
            and (match := pattern.search(passage.text))
        ]

        def is_worse(item: tuple[Passage, str]) -> tuple[bool, bool]:
            passage, text = item
            return passage.field != field, len(passage.text.rstrip(".")) != len(text)

        return min(found, key=is_worse, default=None)

    def mentions(self, requirement: str) -> bool:
        words, terms = _words(requirement), skill_terms(requirement)
        return any(
            TextIndex(passage.text).find_any(terms) or bool(words) and _has_all(passage.text, words)
            for passage in self.passages
        )


def _words(text: str) -> list[str]:
    return [word for word in normalize_text(text).split() if len(word) > 1 and word not in STOPWORDS]


def _has_all(text: str, words: list[str]) -> bool:
    plain = normalize_text(text)
    return all(re.search(rf"(?<!\w){_stem(word)}(?!\w)", plain) for word in words)


def _can_be_criticised(passage: Passage) -> bool:
    if passage.field == FindingField.name:
        return passage.section in (ReviewSection.projects, ReviewSection.certifications)
    return passage.field in FIELDS.values()


def _stem(word: str) -> str:
    if len(word) <= 5:
        return rf"{re.escape(word)}(?:e?s)?"
    return rf"{re.escape(word[: max(5, len(word) - 3)])}\w*"


def cleaned_requirements(texts: Iterable[str], evidence: CVEvidence) -> tuple[str, ...]:
    found: dict[str, str] = {}
    for text in texts:
        line = evidence.written(text, MAX_REQUIREMENT_LENGTH)
        if line:
            found.setdefault(normalize_text(line), line.rstrip("."))
    return tuple(text for key, text in found.items() if key)[:MAX_REQUIREMENTS]


def numbered(texts: Iterable[str]) -> list[Requirement]:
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
    field = FIELDS[problem.field] if problem.field else None
    found = evidence.find_quote(problem.quote, part, problem.entry, field)
    title, detail = evidence.written(problem.title, MAX_TITLE_LENGTH), evidence.written(problem.detail, MAX_DETAIL_LENGTH)
    if found is None or not title or not detail:
        return None
    passage, quote = found
    if not _can_be_criticised(passage) or _place(passage.section, passage.entry_id, passage.field) in taken:
        return None
    is_headline = passage.field == FindingField.headline
    if is_headline and evidence.declares_the_target_role(f"{title} {detail}", is_headline=True):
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


def _is_a_name(written: str, passage: Passage, evidence: CVEvidence) -> bool:
    content = evidence.content
    names = [content.first_name, content.last_name, *content.skills, *(job.company for job in content.jobs)]
    names += [name for study in content.studies for name in (study.institution, study.degree)]
    known = {word for name in names if name for word in normalize_text(name).split()}
    if known.issuperset(normalize_text(written).split()):
        return True
    has_titles = passage.field in (FindingField.headline, FindingField.position)
    before = passage.text[: passage.text.find(written)].rstrip()
    return written[:1].isupper() and not written.isupper() and not has_titles and before[-1:] not in ("", ".", "!", "?", ":")


def _is_a_misspelling(written: str, correct: str, passage: Passage, evidence: CVEvidence) -> bool:
    if written.casefold() == correct.casefold() or re.search(r"\d", correct) or _is_a_name(written, passage, evidence):
        return False
    first, second = strip_accents(written).casefold(), strip_accents(correct).casefold()
    if written.isupper() and first == second:
        return False
    return are_similar(first, second, SIMILAR_WORD)


def _sentence_with(written: str, text: str) -> str:
    sentence = next((part for part in re.split(r"(?<=[.!?])\s+", text) if written in part), text)
    return sentence if len(sentence) <= MAX_SENTENCE_LENGTH else written


def _spelling(part: AnalysisSection, analysis: SectionAnalysis, evidence: CVEvidence) -> list[ReviewFinding]:
    sections: dict[ReviewSection, dict[str, tuple[str, Passage]]] = {}
    for item in analysis.misspellings:
        found, correct = evidence.find_quote(item.written, part, item.entry), _plain(item.correct, MAX_WRITTEN_LENGTH)
        if found is None or not correct or len(item.written) > MAX_WRITTEN_LENGTH:
            continue
        passage, written = found
        if _can_be_criticised(passage) and _is_a_misspelling(written, correct, passage, evidence):
            sections.setdefault(passage.section, {}).setdefault(written, (correct, passage))
    title, detail = SPELLING[evidence.language]
    findings = []
    for section, words in sections.items():
        written, (_, passage) = next(iter(words.items()))
        pairs = ", ".join(f"{wrong} → {correct}" for wrong, (correct, _) in list(words.items())[:MAX_MISSPELLINGS])
        findings.append(
            ReviewFinding(
                id=_id(FindingCode.spelling, section, *words),
                source=FindingSource.ai,
                code=FindingCode.spelling,
                severity=FindingSeverity.warning,
                category=None,
                section=section,
                entry_id=passage.entry_id,
                field=passage.field,
                text_kind=passage.text_kind,
                title=title,
                detail=detail.format(pairs),
                quote=_sentence_with(written, passage.text),
                affects_score=False,
            )
        )
    return findings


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
    return RequirementStatus.partial if proved else RequirementStatus.missing


def _strengths(found: list[tuple[AnalysisSection, QuotedStrength]], evidence: CVEvidence) -> list[dict]:
    strengths: list[dict] = []
    for part, strength in found:
        quoted, text = evidence.find_quote(strength.quote, part), evidence.written(strength.text, MAX_STRENGTH_LENGTH)
        if quoted and text and not any(_is_the_same_strength(text, quoted[1], other) for other in strengths):
            strengths.append({"text": text, "quote": quoted[1]})
    return strengths[:MAX_STRENGTHS]


def _is_the_same_strength(text: str, quote: str, other: dict) -> bool:
    first, second = normalize_text(quote), normalize_text(other["quote"])
    if f" {first} " in f" {second} " or f" {second} " in f" {first} ":
        return True
    words, others = set(_words(text)), set(_words(other["text"]))
    return len(words & others) >= SAME_STRENGTH * max(len(words | others), 1)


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
        [
            *_spelling(part, analysis, evidence),
            *(finding for problem in analysis.problems if (finding := _finding_of(problem, part, evidence, taken))),
        ]
        for part, analysis in analyses.items()
    ]
    missing = [text for text, status in statuses if status == RequirementStatus.missing] if is_complete else []
    missing = [text for text in missing if not evidence.mentions(text)]
    not_shown = [_not_shown(text, evidence.language) for text in missing[:MAX_NOT_SHOWN]]
    quoted = list({finding.id: finding for finding in _one_from_each(groups)}.values())
    quoted.sort(key=lambda finding: SEVERITIES.index(finding.severity))
    findings = quoted[: MAX_AI_FINDINGS - len(not_shown)] + not_shown
    return CheckedAnalysis(
        requirements=[{"text": text, "status": status.value} for text, status in statuses],
        strengths=_strengths(strengths, evidence),
        findings=[finding.model_dump(mode="json") for finding in findings],
    )


def fit_from_requirements(requirements: list[dict], *, is_complete: bool = True) -> Fit | None:
    points = {RequirementStatus.shown: 1.0, RequirementStatus.partial: 0.5}
    weights = [max(3 - index // 3, 1) for index in range(len(requirements))]
    earned = sum(weight * points.get(item["status"], 0) for weight, item in zip(weights, requirements, strict=True))
    share = earned / sum(weights)
    if share >= HIGH_FIT:
        return Fit.high
    if not is_complete:
        return None
    return Fit.medium if share >= MEDIUM_FIT else Fit.low


def in_order(findings: list[ReviewFinding]) -> list[ReviewFinding]:
    return sorted(findings, key=lambda finding: (SEVERITIES.index(finding.severity), SOURCES.index(finding.source)))


def can_be_a_priority(finding: ReviewFinding) -> bool:
    is_optional = finding.code == FindingCode.missing_experience and not finding.affects_score
    return finding.code not in NEVER_A_PRIORITY and not is_optional


def final_priorities(chosen: Iterable[str], findings: list[ReviewFinding]) -> list[str]:
    findings = [finding for finding in findings if can_be_a_priority(finding)]
    known = {finding.id for finding in findings}
    errors = [finding.id for finding in findings if finding.severity == FindingSeverity.error]
    selected = [finding_id for finding_id in dict.fromkeys(chosen) if finding_id in known]
    selected = selected or [finding.id for finding in in_order(findings)]
    others = [finding_id for finding_id in selected if finding_id not in errors]
    return [*sorted(errors, key=_position_in(selected)), *others][: max(MAX_PRIORITIES, len(errors))]


def _position_in(ids: list[str]) -> Callable[[str], int]:
    return lambda finding_id: ids.index(finding_id) if finding_id in ids else len(ids)
