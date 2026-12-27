import re
from collections.abc import Callable
from typing import Any

from aptum_api.common.utils import strip_accents
from aptum_api.modules.cv_review.content import CVContent

HIDDEN = "[…]"
HIDDEN_MARK = re.compile(r"\[\s*(?:…|\.\s*\.\s*\.)\s*\]")
LAST_PHONE_DIGITS = 7
LONGEST_MONEY = 12
MIN_PHONE_DIGITS, MAX_PHONE_DIGITS = 6, 15

_PARTICLES = frozenset({"a", "al", "da", "das", "de", "del", "di", "do", "dos", "e", "el", "la", "las", "los", "van", "von", "y"})
_DOMAIN_END = r"(?:com|net|org|edu|gob|info|io|dev|pe|es|me|app)"
_EMAIL = re.compile(
    r"(?<![\w.+-])[\w.+-]+\s?(?:@|\(at\)|\[at\]|(?<=\s)arroba(?=\s))\s?"
    rf"(?:[\w-]+(?:\s?\.\s?{_DOMAIN_END}(?!\w))+|[\w-]+(?:\.[\w-]+)+)",
    re.IGNORECASE,
)
_LINK = re.compile(
    rf"(?:https?://|www\.)\S+|(?<![\w.-])(?:[a-z0-9-]+\.)+{_DOMAIN_END}(?:\.[a-z]{{2}})?/\S+", re.IGNORECASE
)
_USER = re.compile(r"(?<![\w@])@[\w.-]*\w")
_IDENTITY_NUMBER = re.compile(r"(?<!\w)DNI\W{0,3}(?:n[°º.ro]*\W{0,2})?\d{8}(?!\d)", re.IGNORECASE)
_GAP = r"[ .\u00a0-]{0,3}"
_PHONE = re.compile(
    r"(?<![\w+.,/-])(?:"
    r"(?:\+|00)\d(?:[ ().\u00a0-]{0,3}\d){7,14}"
    rf"|(?:\(?51\)?{_GAP})?9\d{{2}}{_GAP}\d{{3}}{_GAP}\d{{3}}"
    rf"|9\d(?:{_GAP}\d{{2}}){{2}}{_GAP}\d{{3}}"
    r"|[67]\d{2}(?:[ .-]\d{3}){2}"
    r"|01\d{7}|0[4-8]\d{7}"
    rf"|\(0\d{{1,2}}\){_GAP}\d{{2,3}}{_GAP}\d{{2,4}}(?:{_GAP}\d{{2}})?"
    r"|0\d{1,2}[ .-]{1,3}\d{3}[ .-]?\d{3,4}"
    r"|\(\d{3}\) ?\d{3}[ .-]\d{4}|\d{3}[ .-]\d{3}[ .-]\d{4}"
    r")(?!\w|[.,/-]\d)"
)
_NAMED_PHONE = re.compile(
    r"(?<!\w)((?:tel(?:[eé]fono|f)?|cel(?:ular)?|m[oó]vil|fijo|whats?app|wsp|phone|mobile|ll[aá]m[ae](?:me|nos)|call me)"
    r"(?:\s+(?:al|es|en|at|is|on|n[uú]mero))?\W{0,3})(\(?\d[\d ().-]{4,18}\d)(?!\w)",
    re.IGNORECASE,
)
_MONEY_BEFORE = re.compile(r"(?:S/\.?|\$|€|£|(?<!\w)(?:USD|PEN|EUR|RUC|soles))\s*:?\s*$", re.IGNORECASE)
_UNIT_AFTER = re.compile(
    r"\s{0,3}(?:%|€|\$|(?:de )?(?:soles|d[oó]lares|euros|USD|PEN|unidades|toneladas|kg|km|personas|clientes|usuarios|users)(?!\w))",
    re.IGNORECASE,
)
_YEARS = re.compile(r"(?:19|20)\d{2}(?:\s*-\s*(?:19|20)\d{2})?")


def _plain_letters(text: str) -> str:
    return "".join(folded if len(folded := strip_accents(char)) == 1 else char for char in text)


def _hide_phone(match: re.Match[str]) -> str:
    number, text = match.group(0), match.string
    is_amount = _MONEY_BEFORE.search(text[max(0, match.start() - LONGEST_MONEY) : match.start()]) or _UNIT_AFTER.match(text, match.end())
    return number if is_amount or number.endswith("000 000") else HIDDEN


def _hide_named_phone(match: re.Match[str]) -> str:
    label, number = match.groups()
    digits = sum(char.isdigit() for char in number)
    if not MIN_PHONE_DIGITS <= digits <= MAX_PHONE_DIGITS or _YEARS.fullmatch(number):
        return match.group(0)
    return f"{label}{HIDDEN}"


def _own_phone(phone: str | None) -> re.Pattern[str] | None:
    digits = re.findall(r"\d", phone or "")[-LAST_PHONE_DIGITS:]
    if len(digits) < LAST_PHONE_DIGITS:
        return None
    return re.compile(rf"(?<!\w)(?:[\d+(][\d+() .-]{{0,12}})?{r'\D{0,3}'.join(digits)}(?!\w)")


def _own_links(urls: tuple[str, ...]) -> list[re.Pattern[str]]:
    addresses = [re.sub(r"^(?:https?://)?(?:www\.)?", "", url.strip(), flags=re.IGNORECASE).rstrip("/") for url in urls]
    return [
        re.compile(rf"(?<![\w.-])(?:https?://)?(?:www\.)?{re.escape(address)}(?:/\S*)?(?![\w-])", re.IGNORECASE)
        for address in sorted(filter(None, addresses), key=len, reverse=True)
    ]


def _own_name(content: CVContent) -> Callable[[str], str]:
    full_name = _plain_letters(f"{content.first_name or ''} {content.last_name or ''}").lower()
    words = [word for word in re.findall(r"[^\W\d_]{2,}", full_name) if word not in _PARTICLES]
    if not words:
        return lambda text: text
    joined = [f"{first}{second}" for first in words for second in words if first != second]
    name = "|".join(sorted(map(re.escape, words), key=len, reverse=True))
    together = "|".join(sorted(map(re.escape, joined), key=len, reverse=True)) or name
    particles = "|".join(sorted(_PARTICLES, key=len, reverse=True))
    several = rf"(?:{name})(?:[\s._-]+(?:(?:{particles})\s+)*(?:{name}))+"
    pattern = re.compile(rf"(?<![^\W_])(?:({several}|{together})|{name})(?![^\W_])", re.IGNORECASE)

    def hidden(text: str) -> str:
        parts, end = [], 0
        for match in pattern.finditer(_plain_letters(text)):
            if match.group(1) or match.group(0)[0].isupper():
                parts += [text[end : match.start()], HIDDEN]
                end = match.end()
        return "".join([*parts, text[end:]])

    return hidden


class PersonalData:
    def __init__(self, content: CVContent) -> None:
        self._links = _own_links(content.link_urls)
        self._phone = _own_phone(content.phone)
        self._without_name = _own_name(content)

    def hide(self, text: str) -> str:
        for pattern in (_EMAIL, *self._links, _LINK, _USER, _IDENTITY_NUMBER, *filter(None, [self._phone])):
            text = pattern.sub(HIDDEN, text)
        text = _NAMED_PHONE.sub(_hide_named_phone, _PHONE.sub(_hide_phone, text))
        return self._without_name(text)

    def hide_all(self, data: Any) -> Any:
        if isinstance(data, str):
            return self.hide(data)
        if isinstance(data, dict):
            return {key: self.hide_all(value) for key, value in data.items()}
        if isinstance(data, list | tuple):
            return [self.hide_all(value) for value in data]
        return data
