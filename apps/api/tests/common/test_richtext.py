import pytest

from aptum_api.common.richtext import (
    Run,
    parse,
    split_sentences,
    to_markdown,
    to_plain,
    to_reportlab,
)
from aptum_api.modules.cvs.schemas import ExperienceCreate, ExperienceUpdate

BULLET = "Cut **p95 latency** by *40%* with ***Redis*** caching."


def _styled(text: str) -> list[tuple[str, bool, bool]]:
    """Non-space runs and their style: what a reader sees, ignoring how whitespace is styled."""
    return [(run.text.strip(), run.bold, run.italic) for run in parse(text) if run.text.strip()]


def test_bold_italic_and_both():
    assert parse(BULLET) == [
        Run("Cut "),
        Run("p95 latency", bold=True),
        Run(" by "),
        Run("40%", italic=True),
        Run(" with "),
        Run("Redis", bold=True, italic=True),
        Run(" caching."),
    ]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("**a *b* c**", [("a", True, False), ("b", True, True), ("c", True, False)]),
        ("*a **b** c*", [("a", False, True), ("b", True, True), ("c", False, True)]),
        ("***a** b*", [("a", True, True), ("b", False, True)]),
        ("**a***b*", [("a", True, False), ("b", False, True)]),
    ],
)
def test_nested_and_overlapping_markers(text, expected):
    assert _styled(text) == expected


@pytest.mark.parametrize(
    "text",
    ["**open", "close**", "2 * 3 * 4", "** spaced **", "x ****y**** z", "a*", "[link](https://x.dev) <b>html</b> # h"],
)
def test_unmatched_or_unsupported_syntax_is_literal(text):
    assert parse(text) == [Run(text)]


def test_escapes_are_literal_characters():
    assert parse(r"5 \* 3 \\ done") == [Run(r"5 * 3 \ done")]
    assert parse(r"\*\*not bold\*\*") == [Run("**not bold**")]


@pytest.mark.parametrize(
    "text", [BULLET, "**a *b* c**", "***a** b*", "**open", r"5 \* 3 \\ x", "a **b. c** d.", "plain"]
)
def test_markdown_round_trip_keeps_text_and_style(text):
    again = to_markdown(parse(text))
    assert to_plain(again) == to_plain(text)
    assert _styled(again) == _styled(text)


def test_reportlab_markup_escapes_text_and_keeps_line_breaks():
    assert to_reportlab("a <b> & **c**\n*d*") == "a &lt;b&gt; &amp; <b>c</b><br/><i>d</i>"


def test_split_sentences_closes_formatting_in_each_piece():
    assert split_sentences("Did **x. Then y** done. End") == ["Did **x.**", "**Then y** done.", "End"]


def test_bullets_are_single_line_and_keep_markers():
    data = ExperienceCreate(
        position="Engineer", employer_id=1, start_date="2024-01", functions=["Built **API**\nfor *payments*"]
    )
    assert data.functions == ["Built **API** for *payments*"]
    assert ExperienceUpdate(functions=["a\r\nb"]).functions == ["a b"]
