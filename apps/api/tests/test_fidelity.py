from datetime import date

from factories import base_cv

from aptum_api.common.numbers import normalize_number, numbers_in
from aptum_api.modules.cv_export.ats.builder import build_ats_document
from aptum_api.modules.cv_export.ats.fidelity import (
    check_fidelity,
    cv_facts,
    enforce_fidelity,
)
from aptum_api.modules.cv_export.ats.keywords import keyword_coverage
from aptum_api.modules.cv_export.ats.pipeline import generate_ats_cv
from aptum_api.modules.cv_export.ats.years import years_of_experience

TODAY = date(2026, 10, 1)


def _setup():
    cv = base_cv()
    facts = cv_facts(cv, years_of_experience(cv.experiences, TODAY))
    return cv, facts, build_ats_document(cv)


def test_number_extraction_and_normalization():
    assert numbers_in("Served 12,000 users, cut 35% latency, 2x faster, 4.70 stars, S3 and EC2") == [
        "12000", "35", "2", "4.7",
    ]
    assert numbers_in("p95 down to 200ms on 5GB") == ["200", "5"]
    assert normalize_number("1,5") == "1.5"


def test_generated_cv_from_cv_passes():
    cv, facts, doc = _setup()
    assert check_fidelity(doc, facts) == []
    assert generate_ats_cv(cv, "Python RAG", today=TODAY).fidelity_issues == []


def test_invented_number_in_bullet_is_removed():
    cv, facts, doc = _setup()
    doc.experiences[0].bullets.append("Grew revenue by 300% in 6 months.")
    warnings = []
    assert enforce_fidelity(doc, cv, facts, warnings) == []
    assert "Grew revenue by 300% in 6 months." not in doc.experiences[0].bullets
    assert [w.code for w in warnings] == ["fidelity_removed"]


def test_changed_employer_title_and_date_are_restored_from_cv():
    cv, facts, doc = _setup()
    exp = doc.experiences[1]
    exp.employer, exp.position, exp.start = "Globex", "Principal Architect", date(2017, 1, 1)
    issues = check_fidelity(doc, facts)
    assert {i.kind for i in issues} == {"employer", "title", "date"}
    assert enforce_fidelity(doc, cv, facts, []) == []
    assert (exp.employer, exp.position, exp.start) == ("Acme Consulting", "Backend Engineer", date(2019, 6, 1))


def test_normalized_comparison_accepts_case_and_accents():
    cv, facts, doc = _setup()
    cv.experiences[0].employer.name = "Nórthwind Labs"
    facts = cv_facts(cv, years_of_experience(cv.experiences, TODAY))
    doc.experiences[0].employer = "northwind labs"
    assert check_fidelity(doc, facts) == []


def test_unrepairable_parts_are_returned_as_issues():
    cv, facts, doc = _setup()
    exp = doc.experiences[0]
    exp.experience_id = None
    exp.employer = "Initech"
    issues = enforce_fidelity(doc, cv, facts, [])
    assert [(i.kind, i.value) for i in issues] == [("employer", "Initech")]


def test_summary_sentence_with_invented_number_is_removed():
    cv, facts, doc = _setup()
    doc.summary = "Backend engineer. Led a team of 25 engineers."
    enforce_fidelity(doc, cv, facts, [])
    assert doc.summary == "Backend engineer."


def test_computed_years_are_allowed_numbers():
    cv = base_cv(summary=None)
    result = generate_ats_cv(cv, today=TODAY)
    assert "14+" in result.document.summary and result.fidelity_issues == []


def test_keyword_coverage_reports_missing_and_supported_without_adding():
    cv = base_cv()
    cv.skills = [ps for ps in cv.skills if ps.skill.name != "Docker"]
    offer = "We want Python, LLMs, Docker, Kubernetes and LangChain. The rest is a plus."
    result = generate_ats_cv(cv, offer, today=TODAY)
    coverage = result.keyword_coverage
    assert coverage.offer_keywords == ["LLMs", "LangChain", "Python", "Docker", "Kubernetes"]
    assert "Python" in coverage.present_in_cv and "Docker" in coverage.present_in_cv
    assert set(coverage.missing) == {"Kubernetes", "LangChain"} | ({"LLMs"} - set(coverage.present_in_cv))
    assert "Kubernetes" not in result.document.plain_text()
    assert coverage.supported_by_saved_cv == [k for k in coverage.missing if k == "LLMs"]


def test_keyword_supported_by_saved_cv_but_trimmed_from_cv():
    cv = base_cv()
    doc = build_ats_document(cv)
    doc.skill_lines = []
    for exp in doc.experiences:
        exp.bullets = []
        exp.skills_line = None
    coverage = keyword_coverage("Swift and Docker", doc, cv)
    assert coverage.missing == ["Docker", "Swift"]
    assert coverage.supported_by_saved_cv == ["Docker", "Swift"]
    assert coverage.coverage == 0.0


def test_no_offer_no_coverage():
    assert generate_ats_cv(base_cv(), today=TODAY).keyword_coverage is None


def test_invented_number_with_unit_is_caught():
    _, facts, doc = _setup()
    doc.experiences[0].bullets.append("Cut p95 latency to 80ms.")
    assert [(i.kind, i.value) for i in check_fidelity(doc, facts)] == [("number", "80")]
