import re

from aptum_api.common.enums import TextLanguage
from aptum_api.common.figures import ONES, SMALL
from aptum_api.common.richtext import to_plain
from aptum_api.common.utils import normalize_text, strip_accents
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
ROLE_STARTS = frozenset({
    "encargada de", "encargado de", "in charge of", "responsable de", "responsable del", "responsible for",
})  # fmt: skip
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

_TRAINING_BEFORE = re.compile(
    r"((?<!\w)(?:capacit|entren|ensen|dict|taller|curso|charla)\w* (?:.* )?)trabajo bajo presion(?!\w)"
)
_PROACTIVE = re.compile(r"(?<!\w)proactiv[oa](?!\w)")
_PERSON_BEFORE = re.compile(
    r"(?<!\w)(?:soy|eres|ser|muy|mas|persona|mujer|hombre|joven|profesional|auxiliar|asistente|practicante|estudiante|actitud"
    r"|(?:responsable|puntual|honest[oa]|organizad[oa]|dinamic[oa]|ordenad[oa]|creativ[oa])(?: y)?"
    r"|\w+d[oe]ra?|\w+dor|\w+ista|tecnic[oa]|secretari[oa]|operari[oa]|cajer[oa]|cociner[oa]|enfermer[oa]|obrer[oa]"
    r"|meser[oa]|ingenier[oa]|niner[oa]) $"
)
COMMON_WORDS = {
    TextLanguage.es: frozenset({
        "agrega", "al", "como", "con", "cuando", "cuenta", "de", "del", "el", "en", "eres", "es", "esta", "este", "esto",
        "explica", "falta", "la", "las", "lo", "los", "mas", "muestra", "para", "pero", "por", "puedes", "que", "resumen",
        "se", "si", "sin", "su", "sus", "te", "tienes", "titular", "trabajas", "tu", "tus", "un", "una", "usas", "y",
    }),
    TextLanguage.en: frozenset({
        "add", "and", "are", "as", "at", "but", "by", "can", "does", "explain", "for", "from", "have", "headline", "help",
        "helps", "how", "if", "in", "is", "it", "not", "of", "on", "or", "say", "show", "shows", "summary", "that", "the",
        "this", "to", "use", "what", "when", "which", "with", "you", "your",
    }),
}  # fmt: skip
_QUOTED = re.compile(r"«[^»]*»|“[^”]*”|\"[^\"]*\"|(?<!\w)'[^']*'(?!\w)")
GENERIC_WORDS = frozenset({
    "ability", "administracion", "advanced", "analisis", "analysis", "area", "atencion", "avanzado", "basic", "basico",
    "buena", "calidad", "capacidad", "conocimiento", "control", "coordinacion", "coordination", "desarrollo", "development",
    "elaboracion", "equipment", "equipo", "experience", "experiencia", "general", "gestion", "good", "habilidad", "handling",
    "herramienta", "intermedio", "knowledge", "level", "management", "manejo", "metodo", "method", "nivel", "norma",
    "operacion", "operation", "organizacion", "organization", "persona", "personal", "planificacion", "planning", "practica",
    "practice", "preparacion", "preparation", "procedimiento", "procedure", "proceso", "process", "professional",
    "profesional", "program", "programa", "protocol", "protocolo", "quality", "registro", "regla", "revision", "rule", "seguimiento",
    "service", "servicio", "sistema", "skill", "software", "standard", "supervision", "support", "system", "tarea", "task",
    "team", "technical", "technique", "tecnica", "tecnico", "tool", "trabajo", "usage", "use", "using", "uso", "work",
    "working",
})  # fmt: skip
_YEARS_IN_WORDS = {word: value for word, value in {**ONES, **SMALL}.items() if 0 < value <= 60}
_NUMBER = rf"\d{{1,2}}|{'|'.join(sorted(_YEARS_IN_WORDS, key=len, reverse=True))}"
_COMPANY_BEFORE = re.compile(r"(?<!\w)(?:empresa|compania|company|firm|negocio|tienda|business)(?: \w+){0,4} $", re.IGNORECASE)
_AGE_BEFORE = re.compile(
    r"(?<!\w)(?:ninos?|ninas?|jovenes|adultos|alumnos|personas|hij[oa]s?|children|kids|students|people) (?:de|of|aged) $",
    re.IGNORECASE,
)
_RANGE_BEFORE = re.compile(r"\d+ ?(?:a|y|to|and|hasta|-|–) ?$", re.IGNORECASE)
_PRODUCT_BEFORE = re.compile(r"(?<!\w)(?:garantia|warranty|guarantee|antiguedad|contrato)(?: \w+){0,3} $", re.IGNORECASE)
_EVENT_BEFORE = re.compile(
    r"(?<!\w)(?:gradu|titul|egres|recib|termin|acab|naci|mud|llegu|estudi)\w*(?: \w+){0,4} hace(?: mas de| casi| unos)? $",
    re.IGNORECASE,
)
_SOMETHING_ELSE = (_COMPANY_BEFORE, _AGE_BEFORE, _RANGE_BEFORE, _PRODUCT_BEFORE, _EVENT_BEFORE)
CLAIMED_YEARS = (
    re.compile(
        rf"(?<![\w.,])({_NUMBER})\s*\+?\s*(?:anos?|years?|yrs?)(?!\w)"
        r"(?=(?:(?!(?<!\w)(?:y|and|con|with) (?:tengo|cuento|con|i|have|mucha)(?!\w))[^.,;\n]){0,40}"
        r"(?<!\w)(?:experiencia|experience)(?!\w)"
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
    return any(pattern.search(text[:start]) for pattern in _SOMETHING_ELSE)


def comparable(text: str) -> str:
    return "".join(plain if len(plain := strip_accents(char)) == 1 else char for char in text)


def without_other_meanings(text: str) -> str:
    text = re.sub(r"(?<=\w )Synergy(?!\w)", "Sistema", to_plain(text))
    plain = re.sub(r"(?<!\w)bajo presion(?= del? )", "con presion", normalize_text(text))
    plain = _TRAINING_BEFORE.sub(r"\1trabajo con presion", plain)
    return _PROACTIVE.sub(_only_about_the_person, plain)


def _only_about_the_person(match: re.Match[str]) -> str:
    before = match.string[: match.start()]
    return match.group(0) if not before or _PERSON_BEFORE.search(before) else "activa"


def same_word_forms(word: str) -> set[str]:
    forms = {word, *(word.removesuffix(ending) for ending in ("s", "es")), re.sub(r"ces$", "z", word)}
    return {form for form in forms if len(form) > 2 or form == word}


def is_generic(word: str) -> bool:
    return not GENERIC_WORDS.isdisjoint(same_word_forms(word))


def is_in_another_language(text: str, language: TextLanguage) -> bool:
    words = normalize_text(_QUOTED.sub(" ", text)).split()
    own = sum(word in COMMON_WORDS[language] for word in words)
    other = sum(word in common for code, common in COMMON_WORDS.items() if code != language for word in words)
    return other >= 2 and other > 2 * own


def names_a_cliche(text: str) -> bool:
    plain = without_other_meanings(text)
    return any(re.search(rf"(?<!\w){re.escape(phrase)}(?!\w)", plain) for phrase in CLICHES)
