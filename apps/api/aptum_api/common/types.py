import re
from datetime import date
from typing import Annotated

from pydantic import (
    AfterValidator,
    BeforeValidator,
    Field,
    PlainSerializer,
    WithJsonSchema,
)

from aptum_api.common.constants import PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH
from aptum_api.common.countries import COUNTRIES


def _parse_year_month(value: object) -> object:
    if isinstance(value, str):
        year, sep, month = value.partition("-")
        if sep and len(year) == 4 and len(month) == 2 and year.isdigit() and month.isdigit():
            return date(int(year), int(month), 1)
        raise ValueError("Expected format YYYY-MM")
    if isinstance(value, date):
        return value.replace(day=1)
    return value


YearMonth = Annotated[
    date,
    BeforeValidator(_parse_year_month),
    PlainSerializer(lambda d: d.strftime("%Y-%m"), return_type=str, when_used="json"),
    WithJsonSchema({"type": "string", "pattern": r"^\d{4}-(0[1-9]|1[0-2])$", "examples": ["2023-03"]}),
]


_EMAIL = re.compile(r"[^@\s\x00]+@[^@\s\x00]+\.[^@\s\x00]+")


def normalize_email(value: str) -> str:
    """How emails are stored and compared."""
    return value.strip().lower()


def _check_email(value: str) -> str:
    value = normalize_email(value)
    if not _EMAIL.fullmatch(value):
        raise ValueError("Enter a valid email address")
    return value


Email = Annotated[
    str, Field(max_length=255), AfterValidator(_check_email), WithJsonSchema({"type": "string", "format": "email"})
]
Password = Annotated[str, Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)]


def _check_country(value: str) -> str:
    if value not in COUNTRIES:
        raise ValueError("Unknown ISO 3166-1 alpha-2 country code")
    return value


CountryCode = Annotated[
    str,
    Field(pattern=r"^[A-Z]{2}$", description="ISO 3166-1 alpha-2"),
    AfterValidator(_check_country),
]
LanguageCode = Annotated[str, Field(pattern=r"^[a-z]{2}$", description="ISO 639-1")]

_RICH_TEXT_DOC = (
    "Inline Markdown subset: `**bold**`, `*italic*`, `***both***`; `\\*` is a literal asterisk. "
    "Anything else is plain text."
)


def _single_line(value: str) -> str:
    return " ".join(value.splitlines())


RichText = Annotated[str, Field(description=_RICH_TEXT_DOC)]
RichTextLine = Annotated[
    str, AfterValidator(_single_line), Field(description=f"{_RICH_TEXT_DOC} One line: line breaks become spaces.")
]
