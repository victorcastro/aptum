import re
from collections.abc import Iterator
from dataclasses import dataclass
from decimal import Decimal

Reading = tuple[Decimal | str, str | None]


@dataclass(frozen=True)
class Quantity:
    start: int
    end: int
    readings: frozenset[Reading]


def _of(unit: str, *values: str | int) -> frozenset[Reading]:
    return frozenset((Decimal(value), unit) for value in values)


HALF = _of("%", 50)
THIRD = _of("%", 33, "33.3", "33.33")
TWO_THIRDS = _of("%", 66, 67, "66.6", "66.7", "66.67")
QUARTER = _of("%", 25)
THREE_QUARTERS = _of("%", 75)

_WHOLE = r"(?:(?:el|la|los|las|mis?|sus?|nuestr[oa]s?|tod[oa]s?)(?!\w))"
_NOT_DUPLICATED = (
    r"(?! (?:(?:el|la|los|las|de|mis?|sus?) )?(?:esfuerzos?|documentos?|registros?|llaves?|datos|tareas?|trabajos?"
    r"|copias?|archivos?|informacion|ropa|prendas|sabanas|camisas|cartas|papel|turnos?|esquinas?|cajas|telas"
    r"|servilletas|toallas)(?!\w))"
)
_NOT_DOUBLE = (
    r"(?![ -](?:grado|turno|titulacion|titulo|fondo|sentido|jornada|check|factor|cara|via|clic|click|nacionalidad"
    r"|rol|funcion|proposito|control|verificacion|punto|degree|major|shifts?|entry|bookkeeping|sided|digits?)(?!\w))"
)
_TIME_AFTER_HALF = r"(?! (?:del? )?(?:ano|mes|semana|dia|camino|periodo|proyecto|partido)(?!\w))"

_WORDS: list[tuple[str, frozenset[Reading]]] = [
    (r"(?:un |1 )?ano y medio|(?:a |one |1 )year and a half", _of("month", 18)),
    (r"(?:un |1 )?mes y medio|(?:a |one |1 )month and a half", _of("month", "1.5")),
    (r"(?:una |1 )?hora y media|(?:an |one |1 )hour and a half", _of("minute", 90)),
    (r"medio ano|half (?:a |of a )?year", _of("month", 6)),
    (r"media hora|half (?:an )?hour", _of("minute", 30)),
    (r"(?:un )?cuarto de hora|(?:a )?quarter of an hour", _of("minute", 15)),
    (r"dos tercios|dos terceras partes|two[ -]thirds", TWO_THIRDS),
    (r"tres cuartos|tres cuartas partes|three[ -](?:quarters|fourths)", THREE_QUARTERS),
    (r"un tercio|(?:una |la )?tercera parte|(?:one|a)[ -]third(?= of(?!\w))|(?:by a|by one|one)[ -]third(?! party)", THIRD),
    (
        (rf"(?:una |la )?cuarta parte|un cuarto(?= (?:del|mas|menos|(?:de )?{_WHOLE})(?!\w))"
        r"|(?<=en )un cuarto(?= ?(?:[.,;:)\n]|$))"
        r"|(?:one|a)[ -]quarter(?= of(?!\w))|(?:by a|by one|one)[ -]quarter"),
        QUARTER,
    ),
    (r"(?:una |la )?quinta parte", _of("%", 20)),
    (r"(?:una |la )?decima parte", _of("%", 10)),
    (rf"la mitad{_TIME_AFTER_HALF}|(?<!a )mitad{_TIME_AFTER_HALF}", HALF),
    (
        (r"(?:in|by|nearly|almost|about|around|over|roughly|than|one) half(?![-\w])(?! (?:a|an)(?!\w))"
        r"|(?<!first )(?<!second )(?<!-)half (?=(?:of |the |our |its |their |my |all ))"
        r"|halved|halving"),
        HALF,
    ),
    (rf"dupli(?:c(?!ad|aci|id|at)\w*|qu\w+){_NOT_DUPLICATED}", _of("x", 2)),
    (rf"(?:he|ha|han|hemos|habia|haber) duplicado{_NOT_DUPLICATED}", _of("x", 2)),
    (rf"tripli(?:c(?!ad|aci|id|at)\w*|qu\w+){_NOT_DUPLICATED}", _of("x", 3)),
    (rf"(?:he|ha|han|hemos|habia|haber) triplicado{_NOT_DUPLICATED}", _of("x", 3)),
    (rf"cuadrupli(?:c(?!ad|aci|id)\w*|qu\w+){_NOT_DUPLICATED}", _of("x", 4)),
    (rf"quintupli(?:c(?!ad|aci|id)\w*|qu\w+){_NOT_DUPLICATED}", _of("x", 5)),
    (rf"(?:el|al) doble{_NOT_DOUBLE}|doble(?= de(?!\w))", _of("x", 2)),
    (rf"(?:doble|doblo|doblar|doblando|doblamos|doblaron){_NOT_DUPLICATED}(?= {_WHOLE})", _of("x", 2)),
    (rf"(?:el|al) triple{_NOT_DOUBLE}|triple(?= de(?!\w))", _of("x", 3)),
    (r"doubl(?:ed|ing)(?! (?:as|down|back|up)(?!\w))", _of("x", 2)),
    (r"to double(?!-)|double (?=(?:the|our|its|their|my|sales|revenue|output|profits?|income)(?!\w))", _of("x", 2)),
    (r"tripl(?:ed|ing)|to triple(?!-)|triple (?=(?:the|our|its|their|my|sales|revenue|output)(?!\w))", _of("x", 3)),
    (r"quadrupl(?:ed|ing)|to quadruple", _of("x", 4)),
    (r"twice(?= (?:as|the|our|its|their|my|more)(?!\w))", _of("x", 2)),
    (r"twice", _of("times", 2)),
    (r"thrice", _of("times", 3)),
    *(
        (rf"{word}fold", _of("x", value))
        for word, value in {
            "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
            "hundred": 100,
        }.items()
    ),
    (r"un par(?= de(?!\w))|a couple(?= of(?!\w))", frozenset({(Decimal(2), None)})),
    *(
        (rf"(?:{word}) (?:puesto|lugar|premio|place|prize)", _of("ordinal", value))
        for value, word in enumerate(
            ("primer|first", "segundo|second", "tercer|third", "cuarto|fourth", "quinto|fifth"), start=1
        )
    ),
]  # fmt: skip
_ORDINALS_OF_A_SOURCE = [
    (r"primer[oa]?|first", 1), (r"segund[oa]|second", 2), (r"tercer[oa]?|third", 3), (r"cuart[oa]|fourth", 4),
    (r"quint[oa]|fifth", 5), (r"sext[oa]|sixth", 6), (r"septim[oa]|seventh", 7), (r"octav[oa]|eighth", 8),
    (r"noven[oa]|ninth", 9), (r"decim[oa]|tenth", 10),
]  # fmt: skip


def _whole_words(pattern: str) -> re.Pattern[str]:
    return re.compile(rf"(?<!\w)(?:{pattern})(?!(?<=\w)\w)", re.IGNORECASE)


_PATTERNS = [(_whole_words(pattern), readings) for pattern, readings in _WORDS]
_ORDINAL_PATTERNS = [(_whole_words(pattern), _of("ordinal", value)) for pattern, value in _ORDINALS_OF_A_SOURCE]

_MERIDIAN = r"(?P<half>[ap])\.? ?m(?:\.|(?!\w))"
_PART_OF_THE_DAY = r"de la (?P<part>manana|tarde|noche)(?!\w)"
_CLOCK = re.compile(
    rf"(?<![\w.,:/])(?P<hour>\d{{1,2}})(?:[:.](?P<minutes>[0-5]\d))? ?(?:{_MERIDIAN}|{_PART_OF_THE_DAY})"
    r"|(?<![\w.,:/])(?P<hour24>\d{1,2}):(?P<minutes24>[0-5]\d)(?![\d:])",
    re.IGNORECASE,
)
_AT_AN_HOUR = re.compile(r"(?<!\w)las (?P<hour>\d{1,2})(?![\w.,:]*\d)(?! ?%)", re.IGNORECASE)
_WORKING_HOURS = re.compile(
    r"(?:horario|turno|jornada|atencion|lunes a \w+|schedule|shift|hours|monday to \w+),?:? (?:de |from )?"
    r"(?P<first>\d{1,2}) ?(?:a|to|-) ?(?P<second>\d{1,2})(?= ?(?:[.,;)\n]|$))",
    re.IGNORECASE,
)


def _clock_minutes(match: re.Match[str]) -> int | None:
    if match["hour24"]:
        hour, minutes = int(match["hour24"]), int(match["minutes24"])
        return hour * 60 + minutes if hour <= 23 else None
    hour, minutes = int(match["hour"]), int(match["minutes"] or 0)
    if not 1 <= hour <= 12:
        return None
    morning = (match["half"] or "").lower() == "a" or (match["part"] or "").lower() == "manana"
    return (hour % 12 + (0 if morning else 12)) * 60 + minutes


def _clock_quantities(text: str) -> Iterator[Quantity]:
    for match in _CLOCK.finditer(text):
        minutes = _clock_minutes(match)
        if minutes is not None:
            yield Quantity(match.start(), match.end(), _of("clock", minutes))


def hours_without_their_half(text: str, *, source: bool) -> dict[int, frozenset[Reading]]:
    found = {}
    for match in _WORKING_HOURS.finditer(text):
        first, second = int(match["first"]), int(match["second"])
        if 5 <= first <= 12 and second <= first and second >= 1:
            second += 12
        elif not (first < second and 13 <= second <= 23):
            continue
        found[match.start("first")] = _of("clock", first * 60)
        found[match.start("second")] = _of("clock", second * 60)
    if not source:
        for match in _AT_AN_HOUR.finditer(text):
            hour = int(match["hour"])
            if 1 <= hour <= 12:
                found.setdefault(match.start("hour"), _of("clock", hour % 12 * 60, (hour % 12 + 12) * 60))
    return found


def find_quantities(text: str) -> tuple[list[Quantity], str]:
    found = []
    for quantity in _clock_quantities(text):
        found.append(quantity)
        text = _hide(text, quantity)
    for pattern, readings in _PATTERNS:
        for match in pattern.finditer(text):
            quantity = Quantity(match.start(), match.start() + len(match[0].rstrip()), readings)
            found.append(quantity)
            text = _hide(text, quantity)
    return found, text


def ordinals_of_a_source(text: str) -> set[Reading]:
    return {
        reading for pattern, readings in _ORDINAL_PATTERNS if pattern.search(text) for reading in readings
    }


def _hide(text: str, quantity: Quantity) -> str:
    return f"{text[: quantity.start]}{'·' * (quantity.end - quantity.start)}{text[quantity.end :]}"
