import re

from aptum_api.common.utils import strip_accents

_MIN_COMPACT_LENGTH = 8
_MIN_PHONE_DIGITS = 6
_MIN_KNOWN_WORDS = 0.8
_BETWEEN_DIGITS = r"\D{0,12}"
_LOOSE_ACCENTS = re.compile(r"[´`¨˜ˆ¸]")
_HYPHENS = re.compile(r"[\u2010-\u2015\u2212]")
_BROKEN_WORD = re.compile(r"(?<=[^\W\d_])-[ \t]*\n\s*(?=[^\W\d_])")
_SHORT_YEAR_PREFIX = (
    r"(?:(?<!\d)\d{1,2}[/.\-]"
    r"|['’]"
    r"|(?<!\d)(?:\d{4}|\d{2})\s*[-/]\s*"
    r"|\b(?:ene|jan|feb|mar|abr|apr|may|jun|jul|ago|aug|set|sep|oct|nov|dic|dec)[a-z]*\.?[\s\-/]*(?:del?\s+)?)"
)


def _fold(text: str) -> str:
    plain = _HYPHENS.sub("-", _LOOSE_ACCENTS.sub("", text)).replace("ı", "i")
    return strip_accents(plain).casefold()


def _words(text: str) -> list[str]:
    return re.findall(r"[^\W_]+", _fold(text))


class SourceText:
    def __init__(self, text: str) -> None:
        joined = _BROKEN_WORD.sub("", _HYPHENS.sub("-", text))
        folded = [" ".join(_fold(version).split()) for version in (text, joined)]
        self._folded = " \n ".join(folded)
        self._unbroken = re.sub(r" ?([@._\-]) ?", r"\1", self._folded)
        self._without_spaces = re.sub(r"[^\S\n]", "", self._folded)
        words = [*_words(text), "\n", *_words(joined)]
        self._words = f" {' '.join(words)} "
        self._compact = "".join(words)
        self._known = set(words)

    def has_name(self, name: str) -> bool:
        compact = "".join(_words(name))
        if not compact:
            return False
        spaced = f" {' ?'.join(compact)} "
        return re.search(spaced, self._words) is not None or (
            len(compact) >= _MIN_COMPACT_LENGTH and compact in self._compact
        )

    def has_words(self, text: str) -> bool:
        words = _words(text)
        return self.has_name(text) or (bool(words) and self._known.issuperset(words))

    def has_passage(self, text: str) -> bool:
        words = _words(text)
        if not words or self.has_name(text):
            return bool(words)
        unknown = [word for word in words if word not in self._known]
        has_new_number = any(char.isdigit() for word in unknown for char in word)
        return not has_new_number and 1 - len(unknown) / len(words) >= _MIN_KNOWN_WORDS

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
        return re.search(rf"(?<!\d){_BETWEEN_DIGITS.join(digits)}(?!\d)", self._folded) is not None

    def has_year(self, year: int) -> bool:
        short = f"{year % 100:02d}"
        pattern = rf"(?<!\d){year}(?!\d)|{_SHORT_YEAR_PREFIX}{short}(?!\d)|(?<!\d){short}\s*-\s*\d{{2}}(?!\d)"
        return re.search(pattern, self._folded) is not None
