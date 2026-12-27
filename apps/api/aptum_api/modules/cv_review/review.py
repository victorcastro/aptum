from collections.abc import Callable
from datetime import date
from fractions import Fraction
from math import floor

from aptum_api.modules.cv_review.content import CVContent
from aptum_api.modules.cv_review.rules import (
    ENOUGH_CV_WORDS,
    ENOUGH_SKILLS,
    ENOUGH_SUMMARY_WORDS,
    CVFacts,
    average,
    find_problems,
    share_of_enough,
)
from aptum_api.modules.cv_review.schemas import (
    ReviewCategory,
    ReviewCategoryScore,
    ReviewRead,
    ScoreLevel,
)

RULES_VERSION = "1"
LEVELS = ((85, ScoreLevel.strong), (70, ScoreLevel.good), (50, ScoreLevel.fair), (0, ScoreLevel.needs_work))

NAME, CONTACT, HEADLINE, SUMMARY, LOCATION, LINK = 5, 6, 4, 6, 2, 2
EDUCATION, SKILLS, LANGUAGES = 8, 8, 4
DATES, WORDING, YEARS = 5, 6, 4


def _evidence(facts: CVFacts) -> Fraction:
    return facts.described_share if facts.content.jobs else max(facts.described_share, facts.studies_share)


def _presentation(facts: CVFacts) -> Fraction:
    content = facts.content
    points = (
        NAME * bool(content.first_name and content.last_name)
        + CONTACT * bool(content.email or content.phone)
        + HEADLINE * bool(content.headline)
        + SUMMARY * share_of_enough(facts.summary_words, ENOUGH_SUMMARY_WORDS)
        + LOCATION * content.has_location
        + LINK * bool(content.visible_links)
    )
    return Fraction(points, NAME + CONTACT + HEADLINE + SUMMARY + LOCATION + LINK)


def _background(facts: CVFacts) -> Fraction:
    content = facts.content
    points = (
        EDUCATION * bool(content.studies or content.certificates)
        + SKILLS * Fraction(min(len(content.skills), ENOUGH_SKILLS), ENOUGH_SKILLS)
        + LANGUAGES * bool(content.languages)
    )
    return Fraction(points, EDUCATION + SKILLS + LANGUAGES)


def _possible_dates(facts: CVFacts) -> list[bool]:
    content = facts.content
    return [
        *(facts.is_possible(job.start_date) and not facts.is_future(job.end_date) for job in content.jobs),
        *(facts.is_possible(project.start_date) for project in content.projects if project.start_date),
        *(facts.is_possible_year(study.start_year) for study in content.studies if study.start_year or study.end_year),
        *(facts.is_possible(item.issue_date) for item in content.certificates if item.issue_date),
    ]


def _clarity(facts: CVFacts) -> Fraction:
    parts = [
        (DATES, _possible_dates(facts)),
        (WORDING, [item.problem is None for item in facts.written]),
        (YEARS, [facts.years_claim is None]),
    ]
    applicable = [(weight, [Fraction(value) for value in values]) for weight, values in parts if values]
    clean = sum(weight * average(values) for weight, values in applicable) / sum(weight for weight, _ in applicable)
    return clean * Fraction(min(facts.words, ENOUGH_CV_WORDS), ENOUGH_CV_WORDS)


CATEGORIES: dict[ReviewCategory, tuple[int, Callable[[CVFacts], Fraction]]] = {
    ReviewCategory.evidence: (40, _evidence),
    ReviewCategory.presentation: (25, _presentation),
    ReviewCategory.background: (20, _background),
    ReviewCategory.clarity: (15, _clarity),
}


def _rounded(share: Fraction) -> int:
    return floor(share * 100 + Fraction(1, 2))


def review_content(content: CVContent, today: date) -> ReviewRead:
    facts = CVFacts(content, today)
    findings = find_problems(facts)
    shares = {} if content.is_empty else {code: share(facts) for code, (_, share) in CATEGORIES.items()}
    total = sum(weight for weight, _ in CATEGORIES.values())
    score = _rounded(sum(CATEGORIES[code][0] * share for code, share in shares.items()) / total) if shares else None
    return ReviewRead(
        score=score,
        level=None if score is None else next(level for minimum, level in LEVELS if score >= minimum),
        categories=[
            ReviewCategoryScore(
                code=code,
                score=_rounded(shares[code]) if shares else None,
                weight=weight,
                findings_count=sum(finding.category == code for finding in findings),
            )
            for code, (weight, _) in CATEGORIES.items()
        ],
        findings=findings,
        target_role=content.target_role,
        suggested_target_role=content.headline,
        rules_version=RULES_VERSION,
    )
