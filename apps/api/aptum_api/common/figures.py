import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Literal

from aptum_api.common.richtext import to_plain
from aptum_api.common.utils import strip_accents

Language = Literal["es", "en"]
Reading = tuple[Decimal | str, str | None]

ONES = {"uno": 1, "una": 1, "un": 1, "one": 1, "cero": 0, "zero": 0}
SPANISH_UNITS = {
    "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9, "diez": 10,
    "once": 11, "doce": 12, "trece": 13, "catorce": 14, "quince": 15, "dieciseis": 16, "diecisiete": 17,
    "dieciocho": 18, "diecinueve": 19, "veinte": 20, "veintiun": 21, "veintiuno": 21, "veintiuna": 21,
    "veintidos": 22, "veintitres": 23, "veinticuatro": 24, "veinticinco": 25, "veintiseis": 26,
    "veintisiete": 27, "veintiocho": 28, "veintinueve": 29, "treinta": 30, "cuarenta": 40, "cincuenta": 50,
    "sesenta": 60, "setenta": 70, "ochenta": 80, "noventa": 90,
}  # fmt: skip
SPANISH_HUNDREDS = {
    "cien": 100, "ciento": 100,
    **{
        f"{stem}{ending}": value
        for stem, value in {
            "doscient": 200, "trescient": 300, "cuatrocient": 400, "quinient": 500, "seiscient": 600,
            "setecient": 700, "ochocient": 800, "novecient": 900,
        }.items()
        for ending in ("os", "as")
    },
}  # fmt: skip
ENGLISH_UNITS = {
    "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17,
    "eighteen": 18, "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
    "seventy": 70, "eighty": 80, "ninety": 90,
}  # fmt: skip
SMALL = {**SPANISH_UNITS, **SPANISH_HUNDREDS, **ENGLISH_UNITS}
GROUPS = {"hundred": 100, "docena": 12, "docenas": 12, "dozen": 12}
SCALES = {
    "mil": 10**3, "thousand": 10**3, "millon": 10**6, "millones": 10**6, "million": 10**6, "millions": 10**6,
    "billion": 10**9, "billions": 10**9, "billon": 10**12, "billones": 10**12,
}  # fmt: skip
VAGUE = {
    "decenas": 10, "docenas": 12, "dozens": 12, "tens": 10, "cientos": 100, "centenas": 100, "centenares": 100,
    "hundreds": 100, "miles": 10**3, "millares": 10**3, "thousands": 10**3, "millones": 10**6,
    "millions": 10**6, "billions": 10**9,
}  # fmt: skip
HALVES = {"medio", "media", "half"}
OTHER_LANGUAGE_WORDS = {"es": {"ten"}, "en": {"once", "dos"}}
COMMON_NAMES = {"b2b", "b2c", "b2g", "c2c", "p2p"}

DOLLARS = {"$", "USD", "pesos"}
CURRENCIES = {
    "PEN": (r"s/\.?|pen", r"s/\.?|(?:nuevos )?soles|sol|pen"),
    "USD": (r"us\$|u\$s|usd", r"us\$|u\$s|usd|dolares|dolar|dollars?"),
    "EUR": (r"€|eur", r"€|euros?|eur"),
    "GBP": (r"£|gbp", r"£|gbp"),
    "BRL": (r"r\$|brl", r"r\$|brl|reais"),
    "pesos": (r"mxn|cop|clp|ars", r"pesos|mxn|cop|clp|ars"),
    "$": (r"\$", r"\$"),
}
_BEFORE = [
    (unit, re.compile(rf"(?<![^\W_])(?:{before}) ?$", re.IGNORECASE)) for unit, (before, _) in CURRENCIES.items()
]
_AFTER = [
    ("%", re.compile(r" ?(?:%|(?:por ciento|porciento|por cien|percent|per cent|pct)(?!\w))", re.IGNORECASE)),
    ("x", re.compile(r"x(?!\w)", re.IGNORECASE)),
    *(
        (unit, re.compile(rf" ?(?:de )?(?:{after})(?!\w)", re.IGNORECASE))
        for unit, (_, after) in CURRENCIES.items()
    ),
]
_PERCENT_WORDS = re.compile(r" por cien(?:to)?", re.IGNORECASE)
_TIMES = re.compile(r" (?:veces|times)(?!\w)", re.IGNORECASE)
_PERCENT_HINT = re.compile(r"%|porcentaje|por ciento|percent", re.IGNORECASE)
_CURRENCY_HINTS = [
    (unit, re.compile(rf"(?<![^\W_])(?:{after})(?!\w)", re.IGNORECASE)) for unit, (_, after) in CURRENCIES.items()
]

_THOUSANDS_APOSTROPHE = re.compile(r"(?<!\d)\d{1,3}(?:['’´]\d{3})+(?:[.,]\d{3})*(?!\d)")
_TOKEN = re.compile(
    r"(?P<word>(?:usd|pen|eur|gbp|brl|mxn|cop|clp|ars|x)(?=\d))"
    r"|(?P<name>[^\W\d_]+\d[^\W_]*(?:\.\d+)*)"
    r"|(?P<number>\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?(?![\d.,]*\d)|\d+(?:[.,]\d+)*)"
    r"(?P<scale> ?k(?!\w)| ?(?-i:MM?)(?!\w)|(?:bn|mm?)(?!\w))?"
    r"|(?P<letters>[^\W\d_]+)"
    r"|(?P<symbol>[^\w\s]|_|\n)",
    re.IGNORECASE,
)
_RANGE = re.compile(r" ?(?:-|–|—|/|,|a|al|y|o|u|e|hasta|to|and|or) ?(?:y |o |and |or )?", re.IGNORECASE)
_VAGUE_LINK = re.compile(r" (?:de|of)(?!\w)", re.IGNORECASE)


@dataclass(frozen=True)
class Figure:
    written: str
    start: int
    end: int
    value: Decimal | str
    unit: str | None = None
    vague: bool = False
    alone: bool = False
    phrase: str = ""
    readings: frozenset[Reading] = frozenset()


@dataclass(frozen=True)
class _Token:
    kind: str
    text: str
    start: int
    end: int
    value: Decimal | str | None = None


def _normalized(text: str) -> str:
    plain = strip_accents(_THOUSANDS_APOSTROPHE.sub(lambda match: re.sub(r"\D", "", match[0]), text))
    plain = "".join(str(unicodedata.decimal(char)) if char.isdecimal() else char for char in plain)
    plain = "".join(char for char in plain if char == "\n" or unicodedata.category(char) != "Cf")
    return re.sub(r"[^\S\n]+", " ", plain)


def _numeral(raw: str) -> Decimal | str:
    raw = raw.replace(" ", "")
    if re.fullmatch(r"[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?", raw):
        return Decimal(raw.replace(",", ""))
    if re.fullmatch(r"[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?", raw):
        return Decimal(raw.replace(".", "").replace(",", "."))
    if re.fullmatch(r"\d+(?:[.,]\d+)?", raw):
        return Decimal(raw.replace(",", "."))
    return raw


def _scaled(value: Decimal | str, suffix: str, *, money: bool) -> Decimal | str:
    suffix = suffix.strip()
    if isinstance(value, str) or not suffix:
        return value
    if suffix in ("m", "mm") and not money:
        return value
    return value * {"k": 10**3, "bn": 10**9}.get(suffix.lower(), 10**6)


def _tokens(text: str) -> list[_Token]:
    tokens = []
    for match in _TOKEN.finditer(text):
        kind = match.lastgroup if match.lastgroup != "scale" else "number"
        value = None
        end = match.end()
        if kind == "number":
            suffix = match["scale"] or ""
            money = any(pattern.search(text[max(0, match.start() - 5) : match.start()]) for _, pattern in _BEFORE)
            value = _scaled(_numeral(match["number"]), suffix, money=money)
            if suffix.strip() in ("m", "mm") and not money:
                end = match.end("number")
        kind = "word" if kind == "letters" else kind
        tokens.append(_Token(kind, text[match.start() : end], match.start(), end, value))
    return tokens


class _Phrase:
    def __init__(self, tokens: list[_Token], text: str) -> None:
        self.tokens = tokens
        self.text = text
        self.total = Decimal(0)
        self.current: Decimal | None = None
        self.last_scale: Decimal | None = None
        self.current_is_numeral = False

    def _word(self, index: int) -> str:
        if index >= len(self.tokens) or self.tokens[index].kind != "word":
            return ""
        return self.tokens[index].text.lower()

    def _touching(self, index: int) -> bool:
        if index >= len(self.tokens):
            return False
        return self.text[self.tokens[index - 1].end : self.tokens[index].start] in ("", " ")

    def _add_small(self, value: int, connector: str) -> bool:
        if self.current is None:
            if connector and (connector != "and" or self.last_scale is None):
                return False
            self.current = Decimal(value)
            return True
        if self.current_is_numeral:
            return False
        hundreds, rest = divmod(self.current, 100)
        if value < 10 and rest >= 20 and rest % 10 == 0:
            self.current += value
            return True
        if value < 100 and hundreds and rest == 0 and connector != "y":
            self.current += value
            return True
        return False

    def _add_group(self, value: int) -> bool:
        if self.current is not None and self.current >= 100 and not self.current_is_numeral:
            return False
        self.current = (self.current if self.current is not None else 1) * Decimal(value)
        self.current_is_numeral = False
        return True

    def _add_scale(self, value: int) -> bool:
        scale = Decimal(value)
        if self.last_scale is not None and scale > self.last_scale:
            self.total = (self.total + (self.current or 0)) * scale
        elif self.last_scale is None or scale < self.last_scale:
            self.total += (self.current if self.current is not None else 1) * scale
        else:
            return False
        self.current = None
        self.current_is_numeral = False
        self.last_scale = scale
        return True

    def _add(self, index: int, connector: str) -> bool:
        token = self.tokens[index]
        if token.kind == "number":
            if connector or isinstance(token.value, str) or self.current is not None:
                return False
            if self.last_scale is not None and token.value >= self.last_scale:
                return False
            self.current = token.value
            self.current_is_numeral = True
            return True
        word = self._word(index)
        if word in GROUPS:
            return not connector and self._add_group(GROUPS[word])
        if word in SCALES:
            return not connector and self._add_scale(SCALES[word])
        if word in SMALL:
            return self._add_small(SMALL[word], connector)
        return word in ONES and self._add_small(ONES[word], connector)

    def _half_first(self, index: int) -> int:
        following = index + 2 if self._word(index + 1) in ("a", "un") else index + 1
        if self._word(index) in HALVES and self._word(following) in SCALES:
            self.current = Decimal("0.5")
            return following
        return index

    def _half_last(self, index: int) -> int:
        words = [self._word(index + offset) for offset in range(3)]
        length = 2 if words[0] == "y" and words[1] in HALVES else 3 if words == ["and", "a", "half"] else 0
        if not length or self.last_scale is None or self.current is not None:
            return index
        self.total += self.last_scale / 2
        return index + length

    def read(self, start: int) -> int:
        index = self._half_first(start)
        if not self._add(index, ""):
            return start
        index += 1
        while self._touching(index):
            finished = self._half_last(index)
            if finished != index:
                return finished
            connector = self.tokens[index].text.lower()
            connected = connector in ("y", "and", "-") and self._touching(index + 1)
            step = 1 if connected else 0
            if not self._add(index + step, connector if connected else ""):
                break
            index += step + 1
        return index

    @property
    def value(self) -> Decimal:
        return self.total + (self.current or 0)


def _raw_figures(text: str, ignored_words: set[str]) -> list[Figure]:
    tokens = _tokens(text)
    figures = []
    index = 0
    while index < len(tokens):
        token = tokens[index]
        word = token.text.lower()
        if figures and _PERCENT_WORDS.fullmatch(text, figures[-1].end, token.end):
            pass
        elif token.kind == "name":
            figures.append(Figure(token.text, token.start, token.end, word))
        elif token.kind == "number" and isinstance(token.value, str):
            figures.append(Figure(token.text, token.start, token.end, token.value))
        elif word in VAGUE and _VAGUE_LINK.match(text, token.end):
            figures.append(Figure(token.text, token.start, token.end, Decimal(VAGUE[word]), vague=True))
        elif token.kind in ("number", "word") and word not in ignored_words:
            phrase = _Phrase(tokens, text)
            following = phrase.read(index)
            if following > index:
                end = tokens[following - 1].end
                alone = following == index + 1 and word in ONES
                figures.append(Figure(text[token.start : end], token.start, end, phrase.value, alone=alone))
                index = following
                continue
        index += 1
    return figures


def _unit(text: str, figure: Figure) -> tuple[str | None, int]:
    before = text[max(0, figure.start - 5) : figure.start]
    if re.search(r"(?<![^\W_])x$", before, re.IGNORECASE):
        return "x", figure.end
    prefixes = (unit for unit, pattern in _BEFORE if pattern.search(before))
    suffixes = ((unit, match.end()) for unit, pattern in _AFTER if (match := pattern.match(text, figure.end)))
    prefix = next(prefixes, None)
    suffix, end = next(suffixes, (None, figure.end))
    return (suffix if prefix in (None, "$") and suffix else prefix), end


def _scale_of(phrase: str) -> Decimal:
    last = re.search(r"([^\W\d_]+)$", phrase)
    if last is None:
        return Decimal(1)
    suffix = last[1].lower()
    return Decimal({"k": 10**3, "m": 10**6, "mm": 10**6, "bn": 10**9, **SCALES}.get(suffix, 1))


def _figures(text: str, ignored_words: set[str]) -> list[Figure]:
    found = []
    for figure in _raw_figures(text, ignored_words):
        unit, end = _unit(text, figure)
        written = text[_start_with_prefix(text, figure) : end]
        readings = {(figure.value, unit)}
        if _TIMES.match(text, figure.end):
            readings.add((figure.value, "x"))
        found.append(
            replace(figure, end=end, unit=unit, written=written, phrase=figure.written, readings=frozenset(readings))
        )
    for index in range(len(found) - 2, -1, -1):
        first, second = found[index], found[index + 1]
        between = _RANGE.fullmatch(text, first.end, _start_with_prefix(text, second))
        if between is None:
            continue
        if isinstance(first.value, str) or isinstance(second.value, str) or first.vague or second.vague:
            continue
        if first.unit is None:
            scale = _scale_of(second.phrase)
            units = {unit for _, unit in second.readings}
            extra = {(value, unit) for value in (first.value, first.value * scale) for unit in units}
            found[index] = replace(first, readings=first.readings | extra)
        if second.unit is None and first.unit in CURRENCIES and "," not in between[0]:
            found[index + 1] = replace(second, readings=second.readings | {(second.value, first.unit)})
    return found


def _start_with_prefix(text: str, figure: Figure) -> int:
    before = text[max(0, figure.start - 5) : figure.start]
    matches = (match for _, pattern in _BEFORE if (match := pattern.search(before)))
    return min((figure.start - len(before) + match.start() for match in matches), default=figure.start)


def _same_unit(unit: str | None, known: str | None) -> bool:
    return unit == known or ("$" in (unit, known) and {unit, known} <= DOLLARS)


def _is_a_year(value: Decimal, unit: str | None) -> bool:
    return unit is None and 1900 <= value <= 2100


class KnownFigures:
    def __init__(self) -> None:
        self._exact: set[Reading] = set()
        self._vague: set[Decimal] = set()
        self._texts: list[str] = []

    def add(self, text: str | None, *, question: str = "") -> None:
        if not text:
            return
        hints = self._units_named_in(question)
        for version in dict.fromkeys((_normalized(text), _normalized(to_plain(text)))):
            self._texts.append(version)
            for figure in _figures(version, set()):
                if figure.vague:
                    self._vague.add(figure.value)
                    continue
                self._exact |= figure.readings
                if figure.unit == "x":
                    self._exact.add((figure.value, None))
                if figure.unit is None:
                    self._exact |= {(value, unit) for value, _ in figure.readings for unit in hints}

    def supports(self, figure: Figure, text: str) -> bool:
        if figure.vague:
            return figure.value in self._vague or any(
                isinstance(value, Decimal) and value >= 2 * figure.value and not _is_a_year(value, unit)
                for value, unit in self._exact
            )
        if isinstance(figure.value, str):
            return figure.value in COMMON_NAMES or self._names(figure.value)
        if any(
            value == known and _same_unit(unit, known_unit)
            for value, unit in figure.readings
            for known, known_unit in self._exact
        ):
            return True
        name = re.search(r"[^\W\d_]+[ -]?$", text[: figure.start])
        return figure.unit is None and name is not None and self._names(name[0] + figure.written)

    def _names(self, name: str) -> bool:
        parts = r"[ \-_./,]*".join(re.escape(part) for part in re.findall(r"[^\W\d_]+|\d+", name))
        pattern = re.compile(rf"(?<![^\W_]){parts}(?![^\W_])", re.IGNORECASE)
        return any(pattern.search(text) for text in self._texts)

    @staticmethod
    def _units_named_in(question: str) -> set[str]:
        text = _normalized(question)
        units = {unit for unit, pattern in _CURRENCY_HINTS if pattern.search(text)}
        return units | ({"%"} if _PERCENT_HINT.search(text) else set())


def _without_names(text: str, names: Iterable[str | None]) -> str:
    def hidden(match: re.Match[str]) -> str:
        is_money = any(pattern.search(text[max(0, match.start() - 5) : match.start()]) for _, pattern in _BEFORE)
        return match[0] if is_money else "·"

    for name in sorted((_normalized(name or "").strip() for name in names), key=len, reverse=True):
        if re.search(r"\d", name) and re.search(r"[^\W\d_]", name):
            text = re.sub(rf"(?<!\w){re.escape(name)}(?!\w)", hidden, text, flags=re.IGNORECASE)
    return text


def unsupported_figures(
    text: str, known: KnownFigures, language: Language, *, names: Iterable[str | None] = ()
) -> list[str]:
    plain = _without_names(_normalized(to_plain(text)), names)
    figures = _figures(plain, OTHER_LANGUAGE_WORDS[language])
    invented = (figure.written for figure in figures if not (figure.alone and figure.unit is None) and not known.supports(figure, plain))
    return list(dict.fromkeys(invented))
