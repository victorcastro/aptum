import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass, replace
from decimal import Decimal
from itertools import pairwise
from typing import Literal

from aptum_api.common.quantities import (
    Reading,
    find_quantities,
    hours_without_their_half,
    ordinals_of_a_source,
)
from aptum_api.common.richtext import to_plain
from aptum_api.common.utils import strip_accents

Language = Literal["es", "en"]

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
_JOINED_UNITS = {
    f"{tens}{unit}": SPANISH_UNITS[f"{tens}a"] + value
    for tens in ("treint", "cuarent", "cincuent", "sesent", "setent", "ochent", "novent")
    for name, value in {"un": 1, "uno": 1, "una": 1, **dict(list(SPANISH_UNITS.items())[:8])}.items()
    for unit in (f"ai{name}", f"i{name}")
}
SMALL = {**_JOINED_UNITS, **SPANISH_UNITS, **SPANISH_HUNDREDS, **ENGLISH_UNITS}
GROUPS = {
    "hundred": 100, "centenar": 100, "centenares": 100, "centena": 100, "centenas": 100, "decena": 10, "decenas": 10,
    "docena": 12, "docenas": 12, "dozen": 12, "quincena": 15, "veintena": 20, "treintena": 30, "cincuentena": 50,
}  # fmt: skip
SCALES = {
    "mil": 10**3, "millar": 10**3, "millares": 10**3, "thousand": 10**3, "millon": 10**6, "millones": 10**6, "million": 10**6, "millions": 10**6,
    "billion": 10**9, "billions": 10**9, "billon": 10**12, "billones": 10**12,
}  # fmt: skip
VAGUE = {
    "decenas": 10, "docenas": 12, "dozens": 12, "tens": 10, "cientos": 100, "centenas": 100, "centenares": 100,
    "hundreds": 100, "miles": 10**3, "millares": 10**3, "thousands": 10**3, "millones": 10**6,
    "millions": 10**6, "billions": 10**9,
}  # fmt: skip
HALVES = {"medio", "media", "half"}
ALWAYS_VAGUE = {
    "decenas", "docenas", "dozens", "cientos", "centenas", "centenares", "hundreds", "millares", "thousands",
}  # fmt: skip
OTHER_LANGUAGE_WORDS = {"es": {"ten"}, "en": {"once", "dos", "miles"}}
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
    ("%", re.compile(r" ?(?:%|(?:por ciento|porciento|por siento|porsiento|por cien|percent|per cent|pct)(?!\w))", re.IGNORECASE)),
    ("x", re.compile(r"(?:x|[ -]?fold)(?!\w)", re.IGNORECASE)),
    ("lucas", re.compile(r" lucas?(?!\w)", re.IGNORECASE)),
    (
        "ordinal",
        re.compile(r"\.?(?:er|ero|era|ra|ro|do|da|to|ta|mo|ma|vo|va|no|na|o|a|°|º|st|nd|rd|th)(?!\w)", re.IGNORECASE),
    ),
    *(
        (unit, re.compile(rf" ?(?:de )?(?:{after})(?!\w)", re.IGNORECASE))
        for unit, (_, after) in CURRENCIES.items()
    ),
]
_PERCENT_WORDS = re.compile(r" por cien(?:to)?", re.IGNORECASE)
_TIMES = re.compile(r" (?:veces|times)(?!\w)", re.IGNORECASE)
_MULTIPLIED = re.compile(
    r" (?:veces|times)(?: (?:mas|mayor(?:es)?|menos|el|la|los|las|more|less|as|the|faster|higher|larger|bigger)(?!\w))",
    re.IGNORECASE,
)
_DURATIONS = [
    (re.compile(r" (?:anos?|years?)(?!\w)", re.IGNORECASE), "month", 12),
    (re.compile(r" (?:mes(?:es)?|months?)(?!\w)", re.IGNORECASE), "month", 1),
    (re.compile(r" (?:horas?|hours?)(?!\w)", re.IGNORECASE), "minute", 60),
    (re.compile(r" (?:minutos?|minutes?)(?!\w)", re.IGNORECASE), "minute", 1),
]
_HALF_AFTER_NOUN = re.compile(
    r" (?:anos|mes(?:es)?|horas?|dias?|semanas?) y medi[oa](?!\w)"
    r"| (?:years?|months?|hours?|days?|weeks?) and a half(?!\w)",
    re.IGNORECASE,
)
_POSITION = re.compile(r"(?<!\w)(?:puesto|lugar|top|numero|nro\.?|n°|#) ?$", re.IGNORECASE)
_PERCENT_HINT = re.compile(r"%|porcentaje|por ciento|percent", re.IGNORECASE)
_MONEY_HINT = re.compile(r"(?<!\w)(?:cuanto dinero|dinero|how much money|money)(?!\w)", re.IGNORECASE)
_ASKED = re.compile(r"(?<!\w)(?:cuant[oa]s?|que porcentaje|how|what)(?!\w)", re.IGNORECASE)
_NOT_ONLY_A_FIGURE = re.compile(
    r"(?!(?:de|del|entre|a|al|y|o|unos|unas|casi|mas|menos|como|aproximadamente|aprox|from|to|between|and|or|about"
    r"|around|almost|mensual(?:es)?|por|al|mes|dia|ano|semana|per|month|day|year|week)(?!\w))[^\W\d_]+",
    re.IGNORECASE,
)
_CURRENCY_HINTS = [
    (unit, re.compile(rf"(?<![^\W_])(?:{after})(?!\w)", re.IGNORECASE)) for unit, (_, after) in CURRENCIES.items()
]

_THOUSANDS_APOSTROPHE = re.compile(r"(?<!\d)\d{1,3}(?:['’´]\d{3})+(?:[.,]\d{3})*(?!\d)")
_AND_SOMETHING = re.compile(r" y (?:pico|tant[oa]s)(?: de)?(?!\w)", re.IGNORECASE)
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
_STRICT_RANGE = re.compile(r"-|–|—| (?:a|al|hasta|to) ", re.IGNORECASE)
_VAGUE_LINK = re.compile(r" (?:de|of)(?!\w)", re.IGNORECASE)

_ACRONYM_BEFORE = re.compile(r"(?<![^\W_])(?!(?:USD|PEN|EUR|GBP|BRL|MXN|COP|CLP|ARS)(?!\w))[A-Z]{2,}[ -]?$")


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
    return _AND_SOMETHING.sub("", re.sub(r"[^\S\n]+", " ", plain))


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
        self.last_group: Decimal | None = None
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
        self.last_group = Decimal(value)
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
        if self._word(index) in HALVES and self._word(following) in {**SCALES, **GROUPS}:
            self.current = Decimal("0.5")
            return following
        return index

    def _half_last(self, index: int) -> int:
        words = [self._word(index + offset) for offset in range(3)]
        length = 2 if words[0] == "y" and words[1] in HALVES else 3 if words == ["and", "a", "half"] else 0
        if not length:
            return index
        self.total += (self.last_group or 1 if self.current is not None else self.last_scale) / Decimal(2)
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


def _raw_figures(text: str, ignored_words: set[str], *, source: bool) -> list[Figure]:
    tokens = _tokens(text)
    always_vague = ALWAYS_VAGUE if source else ALWAYS_VAGUE | {"miles"}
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
        elif word in VAGUE and word not in ignored_words and (word in always_vague or _VAGUE_LINK.match(text, token.end)):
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


def _with_half_after_noun(text: str, figure: Figure) -> Figure:
    half = _HALF_AFTER_NOUN.match(text, figure.end)
    if half is None or isinstance(figure.value, str) or figure.vague or figure.value % 1:
        return figure
    return replace(figure, value=figure.value + Decimal("0.5"), alone=False)


def _readings(text: str, figure: Figure, unit: str | None, *, source: bool) -> set[Reading]:
    readings = {(figure.value, unit)}
    if isinstance(figure.value, str) or figure.vague:
        return readings
    if unit == "x" and source:
        readings.add((figure.value, "times"))
    if unit is not None:
        return readings
    if _MULTIPLIED.match(text, figure.end):
        return {(figure.value, "x"), (figure.value, "times")} if source else {(figure.value, "x")}
    if _TIMES.match(text, figure.end):
        readings.add((figure.value, "times"))
    if source and _POSITION.search(text[: figure.start]):
        readings.add((figure.value, "ordinal"))
    for noun, duration, factor in _DURATIONS:
        if noun.match(text, figure.end):
            readings.add((figure.value * factor, duration))
            if source and figure.value % 1:
                readings.add((figure.value // 1 * factor, duration))
    return readings


def _figures(text: str, ignored_words: set[str], *, source: bool) -> list[Figure]:
    quantities, remaining = find_quantities(text)
    hours = hours_without_their_half(remaining, source=source)
    found = [
        Figure(text[quantity.start : quantity.end], quantity.start, quantity.end, "", "word", readings=quantity.readings)
        for quantity in quantities
    ]
    for raw_figure in _raw_figures(remaining, ignored_words, source=source):
        figure = _with_half_after_noun(remaining, raw_figure)
        unit, end = _unit(remaining, figure)
        written = text[_start_with_prefix(remaining, figure) : end]
        readings = _readings(remaining, figure, unit, source=source) | hours.get(figure.start, frozenset())
        found.append(
            replace(figure, end=end, unit=unit, written=written, phrase=figure.written, readings=frozenset(readings))
        )
    found.sort(key=lambda figure: figure.start)
    return _with_the_units_of_ranges(remaining, found, source=source)


def _with_the_units_of_ranges(text: str, found: list[Figure], *, source: bool) -> list[Figure]:
    for index in range(len(found) - 2, -1, -1):
        first, second = found[index], found[index + 1]
        between = _RANGE.fullmatch(text, first.end, _start_with_prefix(text, second))
        if between is None:
            continue
        if isinstance(first.value, str) or isinstance(second.value, str) or first.vague or second.vague:
            continue
        only_shared = not source and _STRICT_RANGE.fullmatch(between[0]) is not None
        if first.unit is None and second.unit != "ordinal":
            scale = _scale_of(second.phrase)
            units = {unit for _, unit in second.readings}
            extra = {(value, unit) for value in (first.value, first.value * scale) for unit in units}
            keeps_own = not only_shared or second.unit is None
            found[index] = replace(first, readings=first.readings | extra if keeps_own else frozenset(extra))
        if second.unit is None and first.unit in CURRENCIES and "," not in between[0]:
            shared = {(second.value, first.unit)}
            found[index + 1] = replace(second, readings=frozenset(shared) if only_shared else second.readings | shared)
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
        self._vague: set[Reading] = set()
        self._names: set[str] = set()

    def add(self, text: str | None, *, question: str = "") -> None:
        if not text:
            return
        for version in dict.fromkeys((_normalized(text), _normalized(to_plain(text)))):
            figures = _figures(version, set(), source=True)
            hints = self._units_asked_in(question) if self._is_only_figures(version, figures) else set()
            self._exact |= ordinals_of_a_source(version)
            for figure in figures:
                if figure.vague:
                    self._vague |= figure.readings
                    continue
                self._exact |= figure.readings
                self._names |= _names_of(version, figure)
                if figure.unit is None and isinstance(figure.value, Decimal):
                    self._exact |= {(figure.value, unit) for unit in hints}

    def supports(self, figure: Figure, text: str) -> bool:
        if figure.vague:
            return self._supports_vague(figure)
        if figure.unit is None and isinstance(figure.value, str) and figure.value in COMMON_NAMES:
            return True
        if any(
            value == known and _same_unit(unit, known_unit)
            for value, unit in figure.readings
            for known, known_unit in self._exact
        ):
            return True
        return bool(self._names & _names_of(text, figure))

    def _supports_vague(self, figure: Figure) -> bool:
        return any(
            value == known and _same_unit(unit, known_unit)
            for value, unit in figure.readings
            for known, known_unit in self._vague
        ) or any(
            isinstance(known, Decimal)
            and known >= 2 * figure.value
            and _same_unit(figure.unit, known_unit)
            and not _is_a_year(known, known_unit)
            for known, known_unit in self._exact
        )

    @staticmethod
    def _is_only_figures(text: str, figures: list[Figure]) -> bool:
        if len(figures) <= 1:
            return True
        between = (text[first.end : second.start] for first, second in pairwise(figures))
        return not any(_NOT_ONLY_A_FIGURE.search(words) for words in (*between, text[figures[-1].end :]))

    @staticmethod
    def _units_asked_in(question: str) -> set[str]:
        text = _normalized(question)
        if len(_ASKED.findall(text)) > 1:
            return set()
        units = {unit for unit, pattern in _CURRENCY_HINTS if pattern.search(text)}
        if not units and _MONEY_HINT.search(text) and not _PERCENT_HINT.search(text):
            units = {"PEN"}
        return units | ({"%"} if _PERCENT_HINT.search(text) else set())


def _names_of(text: str, figure: Figure) -> set[str]:
    if isinstance(figure.value, str):
        name = re.fullmatch(r"([^\W\d_]+)(\d+(?:\.\d+)?)", figure.value)
        return {f"{name[1]}{_plain_number(Decimal(name[2]))}" if name else figure.value} - {""}
    before = re.search(r"([^\W\d_]+)[ -]?$", text[: figure.start])
    if before is None or figure.vague or not figure.phrase[-1:].isdigit():
        return set()
    if figure.unit == "ordinal" and text[figure.start - 1] == "-":
        return {f"{before[1]}{figure.phrase}{text[figure.start + len(figure.phrase) : figure.end]}".lower()}
    if figure.unit is not None:
        return set()
    if re.match(r" (?:mil|mill\w+|bill\w+|thousand|hundred)(?!\w)|[^\W_]", text[figure.end :], re.IGNORECASE):
        return _name_with_a_letter_at_the_end(text, figure, before[1])
    return {f"{before[1].lower()}{_plain_number(figure.value)}"}


def _name_with_a_letter_at_the_end(text: str, figure: Figure, word: str) -> set[str]:
    ending = re.match(r"[^\W\d_]{1,2}(?!\w)", text[figure.end :])
    return {f"{word}{figure.phrase}{ending[0]}".lower()} if ending else set()


def _plain_number(value: Decimal) -> str:
    return f"{value.normalize():f}"


def _without_names(text: str, names: Iterable[str | None]) -> str:
    def hidden(match: re.Match[str]) -> str:
        before, after = text[max(0, match.start() - 5) : match.start()], text[match.end() :]
        is_a_quantity = (
            any(pattern.search(before) for _, pattern in _BEFORE)
            or any(pattern.match(after) for _, pattern in _AFTER)
            or re.match(r"[.,]\d", after) is not None
            or (word := re.match(r" ([^\W\d_]+)", after)) is not None
            and word[1].lower() in {**SCALES, **GROUPS}
        )
        return match[0] if is_a_quantity else "·"

    for name in sorted((_normalized(name or "").strip() for name in names), key=len, reverse=True):
        if re.search(r"\d", name) and re.search(r"[^\W\d_]", name):
            text = re.sub(rf"(?<!\w){re.escape(name)}(?!\w)", hidden, text, flags=re.IGNORECASE)
    return text


def unsupported_figures(
    text: str, known: KnownFigures, language: Language, *, names: Iterable[str | None] = ()
) -> list[str]:
    plain = _without_names(_normalized(to_plain(text)), names)
    figures = _figures(plain, OTHER_LANGUAGE_WORDS[language], source=False)
    invented = (figure.written for figure in figures if not (figure.alone and figure.unit is None) and not known.supports(figure, plain))
    return list(dict.fromkeys(invented))


def has_figure(text: str) -> bool:
    plain = _normalized(to_plain(text))
    return any(
        not (figure.alone and figure.unit is None)
        and not (isinstance(figure.value, str) and figure.unit is None)
        and not (isinstance(figure.value, Decimal) and _is_a_year(figure.value, figure.unit))
        and not _ACRONYM_BEFORE.search(plain[: figure.start])
        for figure in _figures(plain, set(), source=True)
    )
