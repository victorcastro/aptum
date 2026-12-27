import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, replace
from datetime import date
from types import SimpleNamespace

from aptum_api.common.figures import has_figure
from aptum_api.common.utils import normalize_text
from aptum_api.modules.cv_export.ats.rules import (
    DUPLICATE_THRESHOLD,
    YearsClaim,
    find_filler,
    meaningful_words,
    overstated_years,
)
from aptum_api.modules.cv_export.ats.text import are_similar
from aptum_api.modules.cv_export.ats.years import (
    YearsOfExperience,
    years_of_experience,
)
from aptum_api.modules.cv_review.content import (
    WRITTEN_FIELDS,
    CVContent,
    Passage,
    passages_of,
)
from aptum_api.modules.cv_review.phrases import (
    CLAIMED_YEARS,
    CLICHES,
    EMPTY_ALONE,
    EMPTY_NOUNS,
    EMPTY_STARTS,
    ROLE_STARTS,
    STOPWORDS,
    comparable,
    is_about_something_else,
    without_other_meanings,
    years_in,
)
from aptum_api.modules.cv_review.schemas import FindingCode, FindingField, ReviewSection

MAX_COMPARED_BULLETS = 200
MONTHS_OF_MARGIN = 6
ENOUGH_DETAILS = 5
SAME_WORD = 0.85


@dataclass(frozen=True)
class WrittenPassage:
    passage: Passage
    useful_words: int
    problem: FindingCode | None = None
    phrase: str | None = None

    @property
    def is_useful(self) -> bool:
        return self.problem not in (FindingCode.filler_only, FindingCode.repeated_bullet)


def _longest_first(phrases: Iterable[str]) -> tuple[str, ...]:
    return tuple(sorted(phrases, key=len, reverse=True))


def _without(text: str, phrases: Iterable[str]) -> str:
    for phrase in phrases:
        text = re.sub(rf"(?<!\w){re.escape(phrase)}(?!\w)", " ", text)
    return text


def _with_filler(passage: Passage, false_claim: str | None) -> WrittenPassage:
    text, is_summary = passage.text, passage.section == ReviewSection.summary
    if false_claim and is_summary:
        text = comparable(text).replace(comparable(false_claim), " ")
    normalized = without_other_meanings(text)
    alone = find_filler(text, _longest_first(EMPTY_ALONE), STOPWORDS)
    others = meaningful_words(_without(normalized, _longest_first(EMPTY_ALONE)), STOPWORDS)
    if alone and len(others) <= (alone.phrase in EMPTY_NOUNS):
        return WrittenPassage(passage, 0, FindingCode.filler_only, alone.phrase)
    starts = () if is_summary else _longest_first(EMPTY_STARTS)
    start = next((phrase for phrase in starts if re.match(rf"{phrase}(?!\w)", normalized)), None)
    if start in ROLE_STARTS and _has_details(passage.text, normalized.removeprefix(start)):
        start = None
    rest = _without(normalized.removeprefix(start or ""), _longest_first(CLICHES))
    cliche = find_filler(normalized, _longest_first(CLICHES), STOPWORDS)
    words = len(rest.split())
    if (cliche and cliche.only_filler) or (start and not words):
        return WrittenPassage(passage, 0, FindingCode.filler_only, start or cliche.phrase)
    if start or cliche:
        return WrittenPassage(passage, words, FindingCode.filler_phrase, start or cliche.phrase)
    return WrittenPassage(passage, words)


def _has_details(text: str, rest: str) -> bool:
    return has_figure(text) or len(meaningful_words(rest, STOPWORDS)) >= ENOUGH_DETAILS


def _has_other_words(words: set[str], others: set[str]) -> bool:
    return any(
        not any(word.isalpha() and are_similar(word, other, SAME_WORD) for other in others - words)
        for word in words - others - STOPWORDS
    )


def _is_repeated(text: str, other: str) -> bool:
    words, others = set(text.split()), set(other.split())
    if 2 * len(words & others) < min(len(words), len(others)):
        return False
    if _has_other_words(words, others) and _has_other_words(others, words):
        return False
    return are_similar(text, other, DUPLICATE_THRESHOLD)


def written_passages(content: CVContent, false_claim: str | None) -> list[WrittenPassage]:
    written = [_with_filler(passage, false_claim) for passage in passages_of(content) if passage.field in WRITTEN_FIELDS]
    bullets = [
        index
        for index, item in enumerate(written)
        if item.passage.field == FindingField.functions and item.is_useful
    ][:MAX_COMPARED_BULLETS]
    different: dict[int | None, list[str]] = {}
    for index in bullets:
        passage = written[index].passage
        texts = different.setdefault(passage.entry_id, [])
        plain = normalize_text(passage.text)
        if any(_is_repeated(plain, text) for text in texts):
            written[index] = replace(written[index], useful_words=0, problem=FindingCode.repeated_bullet, phrase=None)
        else:
            texts.append(plain)
    return written


def useful_words(written: Iterable[WrittenPassage], section: ReviewSection, entry_id: int | None = None) -> int:
    return sum(
        item.useful_words
        for item in written
        if item.passage.section == section and item.passage.entry_id == entry_id
    )


def _months_supported(years: YearsOfExperience, area: str | None) -> int:
    return years.by_area_months.get(area, years.total_months) if area else years.total_months


def claims_too_many_years(content: CVContent, today: date) -> YearsClaim | None:
    original = " ".join(item.text for item in passages_of(content) if item.section == ReviewSection.summary)
    summary = comparable(original)
    if not summary:
        return None
    periods: Sequence = [
        SimpleNamespace(
            start_date=job.start_date, end_date=min(job.end_date or today, today), area=job.area, is_active=True
        )
        for job in content.jobs
    ]
    years = years_of_experience(periods, today)
    for pattern in CLAIMED_YEARS:
        for claim in overstated_years(summary, years, pattern, years_in):
            too_many = claim.claimed * 12 > _months_supported(years, claim.area) + MONTHS_OF_MARGIN
            if too_many and not is_about_something_else(summary, claim.start):
                return replace(claim, text=original[claim.start : claim.start + len(claim.text)])
    return None
