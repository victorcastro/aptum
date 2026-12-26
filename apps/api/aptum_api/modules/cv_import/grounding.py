import re

from aptum_api.common.utils import strip_accents

_MIN_COMPACT_LENGTH = 8
_MIN_PHONE_DIGITS = 6
_PHONE_SEPARATORS = r"[\s().\-–/]*"
_SHORT_YEAR_PREFIX = (
    r"(?:(?<!\d)\d{1,2}[/.\-]"
    r"|['’]"
    r"|(?<!\d)\d{4}\s*[-–/]\s*"
    r"|\b(?:ene|jan|feb|mar|abr|apr|may|jun|jul|ago|aug|set|sep|oct|nov|dic|dec)[a-z]*\.?[\s\-–/]*)"
)


def _fold(text: str) -> str:
    return strip_accents(text).casefold()


def _words(text: str) -> list[str]:
    return re.findall(r"[^\W_]+", _fold(text))


class SourceText:
    def __init__(self, text: str) -> None:
        self._folded = " ".join(_fold(text).split())
        self._unbroken = re.sub(r" ?([@._\-]) ?", r"\1", self._folded)
        self._without_spaces = re.sub(r"\s", "", _fold(text))
        words = _words(text)
        self._words = f" {' '.join(words)} "
        self._compact = "".join(words)

    def has_name(self, name: str) -> bool:
        words = _words(name)
        if not words:
            return False
        compact = "".join(words)
        return f" {' '.join(words)} " in self._words or (
            len(compact) >= _MIN_COMPACT_LENGTH and compact in self._compact
        )

    def has_link(self, url: str) -> bool:
        address = re.sub(r"^https?://(?:www\.)?", "", _fold(url)).rstrip("/")
        return address in self._without_spaces

    def has_email(self, email: str) -> bool:
        pattern = rf"(?<![\w.+\-]){re.escape(_fold(email))}(?![\w\-])"
        return any(re.search(pattern, text) for text in (self._folded, self._unbroken))

    def has_phone(self, phone: str) -> bool:
        digits = re.findall(r"\d", phone)
        if len(digits) < _MIN_PHONE_DIGITS:
            return False
        return re.search(rf"(?<!\d){_PHONE_SEPARATORS.join(digits)}(?!\d)", self._folded) is not None

    def has_year(self, year: int) -> bool:
        short = f"{year % 100:02d}"
        pattern = rf"(?<!\d){year}(?!\d)|{_SHORT_YEAR_PREFIX}{short}(?!\d)"
        return re.search(pattern, self._folded) is not None
