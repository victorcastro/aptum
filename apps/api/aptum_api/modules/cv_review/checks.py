import re
from collections.abc import Callable, Iterable
from hashlib import sha256
from typing import TypedDict
from unicodedata import normalize

from aptum_api.common.enums import TextLanguage
from aptum_api.common.figures import KnownFigures, unsupported_figures
from aptum_api.common.richtext import to_plain
from aptum_api.common.utils import clean_line, normalize_text, strip_accents
from aptum_api.modules.cv_export.ats.text import TextIndex, are_similar
from aptum_api.modules.cv_review.content import CVContent, Passage, passages_of
from aptum_api.modules.cv_review.generation import (
    FoundRequirement,
    ProblemKind,
    QuotedField,
    QuotedProblem,
    QuotedStrength,
    RequirementMatch,
    SectionAnalysis,
)
from aptum_api.modules.cv_review.phrases import (
    CLICHES,
    STOPWORDS,
    is_generic,
    is_in_another_language,
    names_a_cliche,
    same_word_forms,
    without_other_meanings,
)
from aptum_api.modules.cv_review.privacy import HIDDEN, HIDDEN_MARK, PersonalData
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
from aptum_api.modules.skills.categories import skill_key, skill_terms

MAX_TITLE_LENGTH = 100
MAX_DETAIL_LENGTH = 320
MAX_STRENGTH_LENGTH = 240
MAX_SUMMARY_LENGTH = 700
MAX_REQUIREMENT_LENGTH = 80
MAX_NOT_SHOWN = 4
MAX_SUGGESTIONS_WITH_HIGH_FIT = 2
MAX_SPELLING_FINDINGS = 3
MIN_SUMMARY_WORDS = 3
MAX_COMPACT_PASSAGE = 500
MAX_COMPACT_LENGTH = 9000
MIN_QUOTE_LENGTH = 2

MAX_WRITTEN_LENGTH = 60
MAX_MISSPELLINGS = 6
MAX_SENTENCE_LENGTH = 160
SIMILAR_WORD = 0.5
SAME_STRENGTH = 0.6
HIGH_FIT = 0.65
MEDIUM_FIT = 0.35
PARTIAL_POINTS = 0.4
LANGUAGE_NAMES = {
    "spanish": ("espanol", "castellano", "spanish"),
    "english": ("ingles", "english"),
    "portuguese": ("portugues", "portuguese"),
    "french": ("frances", "french"),
    "italian": ("italiano", "italian"),
    "german": ("aleman", "german"),
}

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
        "No encontramos «{}» en tu CV",
        "Si tienes experiencia con esto, cuéntalo donde lo hiciste o agrégalo a tus habilidades.",
    ),
    TextLanguage.en: (
        "We did not find “{}” in your CV",
        "If you have experience with this, say it where you used it or add it to your skills.",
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
    r"(?<!\w)(?:no (?:te |le |les )?(?:aporta|suma|sirve)n?|sin aportar|inutil(?:es)?"
    r"|(?:quitar?|eliminar?|borrar?|sacar?)(?:l[oa]s?| est[aeo]s?| es[aeo]s?)"
    r"|adds? nothing|(?:does|do) ?n[o ]t (?:add|contribute|help)|useless|worthless|pointless|(?:remove|delete) (?:it|this|them|that))(?!\w)"
)
_NOT_KNOWN_ABROAD = re.compile(
    r"(?<!\w)(?:entien|entend|conoc|reconoc|underst|known|familiar)\w*.*"
    r"(?:fuera del? (?:peru|pais)|otros paises|extranjero|outside (?:of )?(?:peru|the country)|other countries|abroad)"
    r"|(?:fuera del? (?:peru|pais)|otros paises|outside (?:of )?(?:peru|the country)|other countries|abroad).*"
    r"(?:entien|entend|conoc|reconoc|underst|known|familiar)"
)
_LEVEL = r"(?:alto|alta|medio|media|bajo|baja|high|medium|low)"
_FIT_LEVEL = re.compile(
    rf"(?<!\w)(?:nivel de encaje|(?:encaje|fit|match)(?: \w+){{0,3}} {_LEVEL}|{_LEVEL} (?:encaje|fit|match))(?!\w)"
)
_ABSENCE = re.compile(
    r"(?<!\w)(?:falta\w*|carece\w*|ausent\w*|no (?:se )?(?:muestra|menciona|aparece|encontr|incluye|tiene|cuenta|ve)\w*"
    r"|missing|lack\w*|absent|(?:not|doesn t|don t|didn t) (?:show|mention|include|find|have|appear))(?!\w)"
)
_THIRD_PERSON = re.compile(r"(?:haber\w*|\w+ó)(?!\w)", re.IGNORECASE)
_ROLE_ABROAD = re.compile(r"(?<!\w)(?:extranjer|exterior|internacional|international|abroad|overseas|remot)\w*")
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
        self._personal_data = PersonalData(content)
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
        self._skills = {*content.skills, *(skill for job in content.jobs for skill in job.skills)}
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
        if not line or _URL.search(line) or HIDDEN_MARK.search(text):
            return None
        plain = normalize_text(line)
        if self._is_about_the_person(plain) or _HARSH.search(plain) or self.declares_the_target_role(line):
            return None
        return None if unsupported_figures(line, self.known, self.language, names=self.names) else line

    def summary(self, text: str, requirements: list[dict]) -> str | None:
        covered = [item["text"] for item in requirements if item["status"] != RequirementStatus.missing]

        def is_consistent(sentence: str) -> bool:
            plain = normalize_text(sentence)
            is_about_absence = _ABSENCE.search(plain) and any(_names(sentence, text, enough=any) for text in covered)
            return not (_FIT_LEVEL.search(plain) or is_about_absence or self.is_in_another_language(sentence))

        sentences = filter(is_consistent, re.split(r"(?<=[.!?])\s+", clean_line(text) or ""))
        return self.written_sentences(" ".join(sentences), MAX_SUMMARY_LENGTH)

    def written_sentences(self, text: str, limit: int) -> str | None:
        kept = ""
        for sentence in re.split(r"(?<=[.!?])\s+", clean_line(text) or ""):
            candidate = f"{kept} {sentence}".strip()
            if kept and len(candidate) > limit:
                break
            kept = self.written(candidate, limit) or kept
        return kept if len(_words(kept)) >= MIN_SUMMARY_WORDS else None

    def skills_in(self, text: str) -> set[str]:
        index = TextIndex(text)
        names = {skill_key(name) for name in self._skills if index.find_any(skill_terms(name))}
        return names | {skill_key(name) for name in re.findall(r"(?<=[\w,] )[A-Z][\w+#]+", text)}

    def is_needed(self, language: str, requirements: Iterable[str]) -> bool:
        names = LANGUAGE_NAMES.get(normalize_text(language), (normalize_text(language),))
        asked = f" {normalize_text(' '.join([self.content.target_role or '', *requirements]))} "
        return any(f" {name} " in asked for name in names)

    def does_the_role(self, passage: Passage) -> bool:
        job = next((job for job in self.content.jobs if job.id == passage.entry_id), None)
        if job is None or passage.section != ReviewSection.experience or not self._role_words:
            return False
        position = _words(job.position)
        return _has_all(job.position, self._role_words) or bool(position) and _has_all(self.content.target_role, position)

    def is_only_foreign(self, text: str) -> bool:
        if _ROLE_ABROAD.search(normalize_text(self.content.target_role or "")):
            return False
        return _NOT_KNOWN_ABROAD.search(normalize_text(text)) is not None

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
        def is_worse(item: tuple[Passage, str]) -> tuple[bool, bool]:
            passage, text = item
            return passage.field != field, len(passage.text.rstrip(".")) != len(text)

        return min(self.find_quotes(quote, part, entry), key=is_worse, default=None)

    def find_quotes(
        self, quote: str, part: AnalysisSection | None, entry: str | None = None
    ) -> list[tuple[Passage, str]]:
        pieces = [piece.strip() for piece in HIDDEN_MARK.split(normalize("NFC", to_plain(clean_line(quote) or "")))]
        fragment = " ".join(HIDDEN.join(pieces).strip(f" \"'“”«».{HIDDEN}").split())
        if len(fragment) < MIN_QUOTE_LENGTH:
            return []
        has_meaning = any(not word.isdigit() for word in _words(HIDDEN_MARK.sub(" ", fragment)))
        exact = r"\s*\S.{0,80}?\s*".join(re.escape(piece.strip()) for piece in fragment.split(HIDDEN))
        pattern = re.compile(rf"(?<!\w){exact}(?!\w)", re.IGNORECASE)
        return [
            (passage, match.group(0))
            for passage in self.passages
            if part in (None, passage.part)
            and (not entry or entry == entry_name(passage.section, passage.entry_id))
            and (match := pattern.search(passage.text))
            and (has_meaning or len(match.group(0)) == len(passage.text))
            and (HIDDEN not in fragment or HIDDEN in self._personal_data.hide(match.group(0)))
        ]

    def mentions(self, requirement: str) -> bool:
        terms = skill_terms(requirement)
        return any(
            TextIndex(passage.text).find_any(terms) or _names(passage.text, requirement)
            for passage in self.passages
            if passage.field != FindingField.institution
        )

    def is_in_another_language(self, text: str, quote: str = "") -> bool:
        for own_text in sorted(filter(None, [quote, *self.names]), key=len, reverse=True):
            text = re.sub(rf"(?<!\w){re.escape(own_text)}(?!\w)", " ", text, flags=re.IGNORECASE)
        return is_in_another_language(text, self.language)

    def shows(self, quote: str) -> bool:
        return any(passage.field != FindingField.institution for passage, _ in self.find_quotes(quote, None))

    def compact_text(self) -> list[str]:
        texts = dict.fromkeys(
            self._personal_data.hide(passage.text) for passage in self.passages if passage.field != FindingField.institution
        )
        kept, left = [], MAX_COMPACT_LENGTH
        for text in texts:
            piece = text[: min(MAX_COMPACT_PASSAGE, left)]
            left -= len(piece)
            kept += [piece] if piece else []
        return kept


def _names(text: str, requirement: str, *, enough: Callable[[Iterable[bool]], bool] = all) -> bool:
    words = [word for word in _words(requirement) if not word.isdigit()]
    main = [word for word in words if not is_generic(word)]
    present = {form for word in normalize_text(text).split() for form in same_word_forms(word)}
    return bool(words) and enough(not present.isdisjoint(same_word_forms(word)) for word in main or words)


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


def _repeats(finding: ReviewFinding, passage: Passage, quote: str) -> bool:
    place = _place(passage.section, passage.entry_id, passage.field)
    if place != _place(finding.section, finding.entry_id, finding.field):
        return False
    if finding.quote is None:
        return True
    first, second = normalize_text(finding.quote), normalize_text(quote)
    return first in second or second in first


def _finding_of(
    problem: QuotedProblem, part: AnalysisSection, evidence: CVEvidence, rule_findings: list[ReviewFinding]
) -> ReviewFinding | None:
    field = FIELDS[problem.field] if problem.field else None
    found = evidence.find_quote(problem.quote, part, problem.entry, field)
    title, detail = evidence.written(problem.title, MAX_TITLE_LENGTH), evidence.written(problem.detail, MAX_DETAIL_LENGTH)
    if found is None or not title or not detail:
        return None
    passage, quote = found
    if not _can_be_criticised(passage) or any(_repeats(finding, passage, quote) for finding in rule_findings):
        return None
    if any(evidence.is_in_another_language(text, quote) for text in (title, detail)):
        return None
    if evidence.is_only_foreign(f"{title} {detail}"):
        return None
    if problem.kind == ProblemKind.off_target and evidence.does_the_role(passage):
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


def _misspellings(
    analyses: dict[AnalysisSection, SectionAnalysis], evidence: CVEvidence
) -> dict[tuple, dict[str, tuple[str, Passage]]]:
    places: dict[tuple, dict[str, tuple[str, Passage]]] = {}
    for part, analysis in analyses.items():
        for item in analysis.misspellings:
            correct = _plain(item.correct, MAX_WRITTEN_LENGTH)
            if not correct or HIDDEN_MARK.search(correct) or len(item.written) > MAX_WRITTEN_LENGTH:
                continue
            for passage, written in evidence.find_quotes(item.written, part):
                if _can_be_criticised(passage) and _is_a_misspelling(written, correct, passage, evidence):
                    place = passage.section, passage.entry_id, passage.field
                    places.setdefault(place, {}).setdefault(written, (correct, passage))
    return places


def _spelling(analyses: dict[AnalysisSection, SectionAnalysis], evidence: CVEvidence) -> list[ReviewFinding]:
    title, detail = SPELLING[evidence.language]
    findings = []
    places = sorted(_misspellings(analyses, evidence).items(), key=lambda place: -len(place[1]))
    for (section, entry_id, field), words in places[:MAX_SPELLING_FINDINGS]:
        written, (_, passage) = next(iter(words.items()))
        pairs = ", ".join(f"{wrong} → {correct}" for wrong, (correct, _) in list(words.items())[:MAX_MISSPELLINGS])
        findings.append(
            ReviewFinding(
                id=_id(FindingCode.spelling, section, entry_id, field, *words),
                source=FindingSource.ai,
                code=FindingCode.spelling,
                severity=FindingSeverity.warning,
                category=None,
                section=section,
                entry_id=entry_id,
                field=field,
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
    return RequirementStatus.partial if proved or evidence.mentions(requirement["text"]) else RequirementStatus.missing


def _strengths(
    found: list[tuple[AnalysisSection, QuotedStrength]], evidence: CVEvidence, requirements: list[str]
) -> list[dict]:
    strengths: list[dict] = []
    for part, strength in found:
        quoted, text = evidence.find_quote(strength.quote, part), evidence.written(strength.text, MAX_STRENGTH_LENGTH)
        if quoted is None or not text or _is_empty_praise(text, *quoted, evidence, requirements):
            continue
        if not any(_is_the_same_strength(text, quoted[1], other, evidence) for other in strengths):
            strengths.append({"text": text, "quote": quoted[1]})
    return strengths[:MAX_STRENGTHS]


def _is_empty_praise(text: str, passage: Passage, quote: str, evidence: CVEvidence, requirements: list[str]) -> bool:
    if passage.field == FindingField.languages and quote and "Native" in passage.text:
        return not evidence.is_needed(passage.text.removesuffix("Native").strip(), requirements)
    is_third_person = evidence.language == TextLanguage.es and _THIRD_PERSON.match(text)
    if is_third_person or names_a_cliche(text) or evidence.is_in_another_language(text, quote):
        return True
    rest = without_other_meanings(quote)
    for phrase in CLICHES if names_a_cliche(quote) else ():
        rest = rest.replace(phrase, " ")
    return len(_words(rest)) < 2 and names_a_cliche(quote)


def _is_the_same_strength(text: str, quote: str, other: dict, evidence: CVEvidence) -> bool:
    first, second = normalize_text(quote), normalize_text(other["quote"])
    if f" {first} " in f" {second} " or f" {second} " in f" {first} ":
        return True
    if evidence.skills_in(f"{text} {quote}") & evidence.skills_in(f"{other['text']} {other['quote']}"):
        return True
    words, others = set(_words(text)), set(_words(other["text"]))
    return len(words & others) >= SAME_STRENGTH * max(len(words | others), 1)


def _one_from_each[T](groups: list[list[T]]) -> list[T]:
    longest = max(map(len, groups), default=0)
    return [group[index] for index in range(longest) for group in groups if index < len(group)]


def _most_useful(
    quoted: list[ReviewFinding], not_shown: list[ReviewFinding]
) -> tuple[list[ReviewFinding], list[ReviewFinding]]:
    warnings = [finding for finding in quoted if finding.severity != FindingSeverity.suggestion]
    suggestions = [finding for finding in quoted if finding.severity == FindingSeverity.suggestion]
    chosen = _one_from_each([not_shown, suggestions])[:MAX_SUGGESTIONS_WITH_HIGH_FIT]
    return [*warnings, *(item for item in suggestions if item in chosen)], [item for item in not_shown if item in chosen]


def checked_analysis(
    analyses: dict[AnalysisSection, SectionAnalysis],
    requirements: list[Requirement],
    rule_findings: list[ReviewFinding],
    evidence: CVEvidence,
    *,
    is_complete: bool,
) -> CheckedAnalysis:
    matches = [(part, match) for part, analysis in analyses.items() for match in analysis.matches]
    proposed = _one_from_each([[(part, item) for item in analysis.strengths] for part, analysis in analyses.items()])
    strengths = _strengths(proposed, evidence, [item["text"] for item in requirements])
    statuses = [(item["text"], _status(item, matches, evidence)) for item in requirements]
    groups = [
        [found for problem in analysis.problems if (found := _finding_of(problem, part, evidence, rule_findings))]
        for part, analysis in analyses.items()
    ]
    missing = [text for text, status in statuses if status == RequirementStatus.missing] if is_complete else []
    not_shown = [_not_shown(text, evidence.language) for text in missing[:MAX_NOT_SHOWN]]
    quoted = list({finding.id: finding for finding in _one_from_each(groups)}.values())
    quoted.sort(key=lambda finding: SEVERITIES.index(finding.severity))
    checked = [{"text": text, "status": status.value} for text, status in statuses]
    if fit_from_requirements(checked, is_complete=is_complete) == Fit.high:
        quoted, not_shown = _most_useful(quoted, not_shown)
    quoted = [*_spelling(analyses, evidence), *quoted]
    findings = quoted[: MAX_AI_FINDINGS - len(not_shown)] + not_shown
    return CheckedAnalysis(
        requirements=checked,
        strengths=strengths,
        findings=[finding.model_dump(mode="json") for finding in findings],
    )


def with_found_requirements(
    checked: CheckedAnalysis, found: Iterable[FoundRequirement], evidence: CVEvidence, *, is_complete: bool
) -> CheckedAnalysis:
    names = {item["id"]: item["text"] for item in numbered(item["text"] for item in checked["requirements"])}
    proved = {names[item.requirement] for item in found if item.requirement in names and evidence.shows(item.quote)}
    requirements = [
        {**item, "status": RequirementStatus.partial.value}
        if item["text"] in proved and item["status"] == RequirementStatus.missing
        else item
        for item in checked["requirements"]
    ]
    solved = {_not_shown(text, evidence.language).id for text in proved}
    findings = [ReviewFinding.model_validate(item) for item in checked["findings"] if item["id"] not in solved]
    if fit_from_requirements(requirements, is_complete=is_complete) == Fit.high:
        not_shown = [item for item in findings if item.code == FindingCode.requirement_not_shown]
        quoted, not_shown = _most_useful([item for item in findings if item not in not_shown], not_shown)
        findings = [*quoted, *not_shown]
    return CheckedAnalysis(
        requirements=requirements,
        strengths=checked["strengths"],
        findings=[finding.model_dump(mode="json") for finding in findings],
    )


def fit_from_requirements(requirements: list[dict], *, is_complete: bool = True) -> Fit | None:
    points = {RequirementStatus.shown: 1.0, RequirementStatus.partial: PARTIAL_POINTS}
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
    is_optional = finding.code == FindingCode.missing_experience and finding.severity == FindingSeverity.suggestion
    return finding.code not in NEVER_A_PRIORITY and not is_optional


def final_priorities(chosen: Iterable[str], findings: list[ReviewFinding]) -> list[str]:
    findings = [finding for finding in findings if can_be_a_priority(finding)]
    known = {finding.id for finding in findings}
    errors = [finding.id for finding in findings if finding.severity == FindingSeverity.error]
    selected = [finding_id for finding_id in dict.fromkeys(chosen) if finding_id in known]
    selected = selected or [finding.id for finding in in_order(findings)]
    spelling = [finding.id for finding in findings if finding.code == FindingCode.spelling]
    repeated = [finding_id for finding_id in selected if finding_id in spelling][1:]
    others = [finding_id for finding_id in selected if finding_id not in (*errors, *repeated)]
    return [*sorted(errors, key=_position_in(selected)), *others][: max(MAX_PRIORITIES, len(errors))]


def _position_in(ids: list[str]) -> Callable[[str], int]:
    return lambda finding_id: ids.index(finding_id) if finding_id in ids else len(ids)
