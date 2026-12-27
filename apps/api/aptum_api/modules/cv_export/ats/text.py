"""Deterministic text helpers of the ATS pipeline: term search and similarity. Generic
normalization lives in `common/utils.py`."""

import re
from difflib import SequenceMatcher
from functools import cache

from aptum_api.common.utils import strip_accents
from aptum_api.modules.skills.categories import skill_key

AMBIGUOUS_TERMS = frozenset({
    "go", "rest", "git", "compose", "lambda", "spring", "express", "combine", "agents", "monitoring",
    "containers", "nest", "node", "rails", "solid", "chroma", "oracle", "swift", "rust", "ruby",
    "ml", "dl", "js", "ts", "eda", "iac", "cdk", "dart", "expo", "flask", "jest", "claude", "gpt",
    "bash", "helm", "serverless", "evals", "prompting", "lora", "torch", "keras", "laravel",
})  # fmt: skip


@cache
def _term_regex(term: str) -> re.Pattern[str]:
    tokens = [re.escape(token) for token in skill_key(term).split(" ") if token]
    body = r"[\s\-_/]+".join(tokens)
    return re.compile(rf"(?<![a-z0-9]){body}(?![a-z0-9])", re.IGNORECASE)


class TextIndex:
    """A piece of text prepared for repeated term lookups."""

    def __init__(self, text: str) -> None:
        self.original = strip_accents(text)

    def find(self, term: str) -> bool:
        if not skill_key(term):
            return False
        ambiguous = skill_key(term) in AMBIGUOUS_TERMS
        for match in _term_regex(term).finditer(self.original):
            if not ambiguous or any(c.isupper() for c in match.group(0)):
                return True
        return False

    def find_any(self, terms: tuple[str, ...] | list[str]) -> bool:
        return any(self.find(term) for term in terms)


def are_similar(first: str, second: str, threshold: float) -> bool:
    if not first or not second:
        return False
    matcher = SequenceMatcher(None, first, second)
    return (
        matcher.real_quick_ratio() >= threshold
        and matcher.quick_ratio() >= threshold
        and matcher.ratio() >= threshold
    )
