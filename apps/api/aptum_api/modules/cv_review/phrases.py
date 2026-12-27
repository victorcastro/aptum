import re

from aptum_api.common.figures import ONES, SMALL
from aptum_api.common.utils import strip_accents
from aptum_api.modules.cv_export.ats.rules import filler_phrases

CLICHES = frozenset({
    "alto sentido de responsabilidad",
    "capacidad de trabajar bajo presion",
    "con ganas de aprender",
    "con muchas ganas de aprender",
    "detail oriented",
    "fast learner",
    "ganas de superacion",
    "go getter",
    "hard working",
    "me adapto a los cambios",
    "orientada a resultados",
    "orientado a resultados",
    "persona proactiva",
    "proactiva",
    "proactivo",
    "results driven",
    "self motivated",
    "synergy",
    "team player",
    "think outside the box",
    "trabajo bajo presion",
})
EMPTY_STARTS = (
    "duties included",
    "encargada de",
    "encargado de",
    "in charge of",
    "mis funciones eran",
    "mis funciones fueron",
    "responsable de",
    "responsable del",
    "responsible for",
    "tasks included",
)
EMPTY_NOUNS = frozenset({
    "demas funciones asignadas",
    "diversas funciones",
    "diversas tareas",
    "entre otras funciones",
    "entre otras tareas",
    "funciones varias",
    "otras funciones asignadas",
    "otras tareas asignadas",
    "tareas varias",
    "various tasks",
    "varias tareas",
})
EMPTY_ALONE = {"participe en reuniones", *EMPTY_NOUNS, *filler_phrases()} - CLICHES - set(EMPTY_STARTS)
STOPWORDS = frozenset({
    "a", "al", "an", "and", "as", "at", "by", "con", "de", "del", "el", "en", "for", "from", "in", "is", "la", "las",
    "lo", "los", "mi", "mis", "o", "of", "on", "or", "para", "por", "que", "se", "sin", "soy", "su", "sus", "the", "to",
    "un", "una", "with", "y",
})  # fmt: skip

_YEARS_IN_WORDS = {word: value for word, value in {**ONES, **SMALL}.items() if 0 < value <= 60}
_NUMBER = rf"\d{{1,2}}|{'|'.join(sorted(_YEARS_IN_WORDS, key=len, reverse=True))}"
_COMPANY_BEFORE = re.compile(r"(?<!\w)(?:empresa|compania|company|firm|negocio|tienda|business)(?: \w+){0,4} $", re.IGNORECASE)
_AGE_BEFORE = re.compile(
    r"(?<!\w)(?:ninos?|ninas?|jovenes|adultos|alumnos|personas|hij[oa]s?|children|kids|students|people) (?:de|of|aged) $",
    re.IGNORECASE,
)
CLAIMED_YEARS = (
    re.compile(
        rf"(?<![\w.,])({_NUMBER})\s*\+?\s*(?:anos?|years?|yrs?)(?!\w)"
        r"(?=[^.;\n]{0,40}(?<!\w)(?:experiencia|experience)(?!\w)"
        r"|\s+(?:como|trabajando|laborando|as|working|en el (?:rubro|sector|area))(?!\w))",
        re.IGNORECASE,
    ),
    re.compile(
        rf"(?<!\w)(?:experiencia|experience)(?: \w+){{0,2}} (?:de|of)(?: mas de| more than| over)? ({_NUMBER})\s*\+?\s*"
        r"(?:anos?|years?)(?!\w)",
        re.IGNORECASE,
    ),
)


def years_in(number: str) -> int:
    return int(number) if number.isdigit() else _YEARS_IN_WORDS[number.lower()]


def is_about_something_else(text: str, start: int) -> bool:
    return _COMPANY_BEFORE.search(text[:start]) is not None or _AGE_BEFORE.search(text[:start]) is not None


def comparable(text: str) -> str:
    return " ".join(strip_accents(text).split())
