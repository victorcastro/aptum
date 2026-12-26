"""Keyword coverage of a job offer, deterministic: which known skills the offer asks for, which
the CV shows, which are missing, and which of the missing ones the saved CV truthfully supports.
It only suggests; nothing is added to the CV."""

from dataclasses import dataclass, field

from aptum_api.modules.cv_export.ats.document import ATSDocument
from aptum_api.modules.cv_export.ats.fidelity import cv_text_blocks
from aptum_api.modules.cv_export.ats.text import TextIndex
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.skills.categories import get_dictionary, skill_key, skill_terms


@dataclass(frozen=True)
class KeywordCoverage:
    offer_keywords: list[str]
    present_in_cv: list[str]
    missing: list[str]
    supported_by_saved_cv: list[str]
    suggestions: list[str] = field(default_factory=list)

    @property
    def coverage(self) -> float:
        return round(len(self.present_in_cv) / len(self.offer_keywords), 2) if self.offer_keywords else 1.0


def offer_keywords(offer: str, cv: CV) -> list[str]:
    """Dictionary skills the offer mentions (name or alias), plus CV skills the dictionary
    does not know. Canonical names, deduplicated, in dictionary order."""
    index = TextIndex(offer)
    found = [entry.name for entry in get_dictionary().entries if index.find_any(entry.terms)]
    known = {skill_key(term) for entry in get_dictionary().entries for term in entry.terms}
    found += [
        ps.skill.name for ps in cv.skills if skill_key(ps.skill.name) not in known and index.find(ps.skill.name)
    ]
    return list(dict.fromkeys(found))


def keyword_coverage(offer: str, doc: ATSDocument, cv: CV) -> KeywordCoverage:
    keywords = offer_keywords(offer, cv)
    document_index = TextIndex(doc.plain_text(skill_labels=False))
    saved_cv_index = TextIndex("\n".join(cv_text_blocks(cv)))
    present = [k for k in keywords if document_index.find_any(skill_terms(k))]
    missing = [k for k in keywords if k not in present]
    supported = [k for k in missing if saved_cv_index.find_any(skill_terms(k))]
    suggestions = [
        f"\"{k}\" appears in your saved CV but not in this one: move it up in your skills or mention it in a bullet."
        for k in supported
    ]
    suggestions += [
        f"\"{k}\" is requested by the offer and not in your saved CV: add it only if you have real experience with it."
        for k in missing
        if k not in supported
    ]
    return KeywordCoverage(keywords, present, missing, supported, suggestions)
