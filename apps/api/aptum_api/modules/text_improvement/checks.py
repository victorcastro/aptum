import re
from dataclasses import dataclass, field
from typing import Any, TypedDict

from aptum_api.common.figures import KnownFigures, unsupported_figures
from aptum_api.common.richtext import to_plain
from aptum_api.common.utils import clean_line, clean_text
from aptum_api.modules.text_improvement.generation import WrittenItems, WrittenText
from aptum_api.modules.text_improvement.schemas import (
    MAX_ITEM_LENGTH,
    MAX_ITEMS,
    MAX_TEXT_LENGTH,
    TextKind,
)

RECOMMENDED_TEXT_LENGTH = 1200

FIGURES_FAILURE = (
    "The AI model wrote figures that you did not give, so the text was discarded; "
    "try again, or add those details to your description"
)
LENGTH_FAILURE = "The AI model sent an empty text or one that is too long; try again or use another model"
LONG_NOTICE = "The text is long for a CV; shorten it if you can"
FORMAT_NOTICE = "The text may have symbols that a CV does not need; check them"

_BULLET = re.compile(r"^\s*(?:[•·▪●◦]\s*|[-–*+]\s+|\d{1,2}[.)]\s+)")
_MARKUP = re.compile(
    r"^\s*(?:#{1,6}\s|>\s|[•·▪●◦]|[-–*+]\s|\d{1,2}[.)]\s|\|)"
    r"|\[[^\]]+\]\([^)]*\)|`|~~|(?<!\w)__|</?[a-z][^>]*>|^\s*(?:-{3,}|={3,})\s*$",
    re.IGNORECASE | re.MULTILINE,
)


class Request(TypedDict):
    kind: str
    language: str
    description: str
    current_text: str | None
    current_items: list[str]
    role: str | None
    organization: str | None
    target_role: str | None


class Question(TypedDict):
    id: str
    text: str
    reason: str


class Draft(TypedDict):
    text: str | None
    items: list[str] | None


@dataclass
class DraftCheck:
    failure: str | None = None
    problems: list[str] = field(default_factory=list)
    notices: list[str] = field(default_factory=list)


def is_a_list(request: Request) -> bool:
    return request["kind"] == TextKind.responsibilities


def cleaned_draft(written: WrittenText | WrittenItems) -> Draft:
    if isinstance(written, WrittenText):
        return Draft(text=clean_text(written.text), items=None)
    items = (clean_line(_BULLET.sub("", item)) for item in written.items)
    return Draft(text=None, items=[item for item in items if item])


def draft_passages(draft: Draft) -> list[str]:
    return draft["items"] if draft["items"] is not None else [draft["text"] or ""]


def known_figures(request: Request, questions: list[Question], answers: dict[str, str | None]) -> KnownFigures:
    known = KnownFigures()
    for text in (request["description"], request["current_text"], *request["current_items"]):
        known.add(text)
    for question in questions:
        known.add(answers.get(question["id"]), question=question["text"])
    return known


def invented_figures(passages: list[str], request: Request, known: KnownFigures) -> list[str]:
    names = (request["role"], request["organization"], request["target_role"])
    found = (unsupported_figures(text, known, request["language"], names=names) for text in passages)
    return list(dict.fromkeys(figure for figures in found for figure in figures))


def _length_problems(draft: Draft) -> list[str]:
    if draft["items"] is None:
        text = draft["text"] or ""
        if not text:
            return ["The text is empty"]
        return [f"The text has more than {MAX_TEXT_LENGTH} characters"] if len(text) > MAX_TEXT_LENGTH else []
    problems = [] if draft["items"] else ["The list is empty"]
    if len(draft["items"]) > MAX_ITEMS:
        problems.append(f"The list has more than {MAX_ITEMS} bullets")
    if any(len(item) > MAX_ITEM_LENGTH for item in draft["items"]):
        problems.append(f"A bullet has more than {MAX_ITEM_LENGTH} characters")
    return problems


def _has_markup(passage: str) -> bool:
    return _MARKUP.search(passage) is not None or "*" in to_plain(passage)


def check_draft(draft: Draft, request: Request, known: KnownFigures) -> DraftCheck:
    check = DraftCheck()
    passages = draft_passages(draft)
    length = _length_problems(draft)
    if length:
        check.failure = LENGTH_FAILURE
        check.problems += length
    figures = invented_figures(passages, request, known)
    if figures:
        check.failure = FIGURES_FAILURE
        check.problems += [f"The user never gave this figure, remove it: {figure}" for figure in figures]
    if draft["text"] and len(draft["text"]) > RECOMMENDED_TEXT_LENGTH:
        check.problems.append(f"The text has more than {RECOMMENDED_TEXT_LENGTH} characters")
        check.notices.append(LONG_NOTICE)
    if any(_has_markup(passage) for passage in passages):
        check.problems.append("The text has a format other than **bold** and *italic*, or loose asterisks")
        check.notices.append(FORMAT_NOTICE)
    return check


def quoted_in(draft: Draft, claim: str) -> str | None:
    quote = clean_line(to_plain(claim).strip(" \"'“”«»."))
    text = " ".join(" ".join(to_plain(passage).split()) for passage in draft_passages(draft))
    return quote if quote and quote.casefold() in text.casefold() else None


def result_of(draft: Draft, notices: list[str]) -> dict[str, Any]:
    return {**draft, "notices": list(dict.fromkeys(notices))}
