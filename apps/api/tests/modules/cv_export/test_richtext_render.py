from datetime import date
from io import BytesIO

import pytest
from docx import Document
from pypdf import PdfReader
from support.factories import base_cv, experience
from support.pdf import pdf_text

from aptum_api.modules.cv_export.ats import rules
from aptum_api.modules.cv_export.ats.builder import build_ats_document
from aptum_api.modules.cv_export.ats.fidelity import cv_facts, enforce_fidelity
from aptum_api.modules.cv_export.ats.pipeline import generate_ats_cv
from aptum_api.modules.cv_export.ats.years import years_of_experience
from aptum_api.modules.cv_export.document import build_cv_data
from aptum_api.modules.cv_export.docx_render import render_cv_docx
from aptum_api.modules.cv_export.templates.modern import ModernTemplate

TODAY = date(2026, 10, 1)
BULLET = "Cut **p95 latency** by *40%* with ***Redis*** caching."
BULLET_PLAIN = "Cut p95 latency by 40% with Redis caching."


def _cv():
    cv = base_cv(summary="Engineer with **backend** focus.\nBuilds *LLM* features.")
    cv.experiences[0].description = "Payments **platform**."
    cv.experiences[0].functions[0].description = BULLET
    cv.projects[0].description = "Open **CLI** for *cloud* costs."
    return cv


def _fonts(pdf: bytes) -> set[str]:
    return {
        str(font.get_object()["/BaseFont"])
        for page in PdfReader(BytesIO(pdf)).pages
        for font in page["/Resources"]["/Font"].values()
    }


@pytest.mark.parametrize(
    "render",
    [
        lambda cv: generate_ats_cv(cv, today=TODAY).pdf,
        lambda cv: ModernTemplate().render(build_cv_data(cv)),
    ],
    ids=["basic", "modern"],
)
def test_pdf_prints_formatting_not_markers(render):
    pdf = render(_cv())
    text = " ".join(pdf_text(pdf).split())
    assert "*" not in text
    assert BULLET_PLAIN in text
    assert "Open CLI for cloud costs." in text
    assert {"/Helvetica-Oblique", "/Helvetica-BoldOblique"} <= _fonts(pdf)


def test_docx_bullet_runs_carry_bold_and_italic():
    document = Document(BytesIO(render_cv_docx(build_cv_data(_cv()))))
    bullet = next(p for p in document.paragraphs if p.text == BULLET_PLAIN)
    styled = {(run.text, bool(run.bold), bool(run.italic)) for run in bullet.runs}
    assert {("p95 latency", True, False), ("40%", False, True), ("Redis", True, True)} <= styled
    summary = next(p for p in document.paragraphs if p.text.startswith("Engineer with"))
    assert "*" not in summary.text
    assert summary.text == "Engineer with backend focus.\nBuilds LLM features."


def test_ats_text_blocks_have_no_markers():
    document = build_ats_document(_cv())
    assert "*" not in document.plain_text()
    assert BULLET_PLAIN in document.plain_text()


def test_duplicate_detection_ignores_markers():
    cv = base_cv()
    cv.experiences = [
        experience("Engineer", "Acme", date(2024, 1, 1), None, ["Built the **billing API** for 5 countries."]),
        experience("Engineer", "Globex", date(2022, 1, 1), date(2023, 12, 1), ["Built the billing API for 5 countries."]),
    ]
    document = build_ats_document(cv)
    warnings = []
    rules.remove_duplicates(document, warnings)
    assert [w.code for w in warnings] == ["duplicate_removed"]
    assert document.experiences[1].bullets == []


def test_fidelity_repair_leaves_no_dangling_markers():
    cv = base_cv()
    years = years_of_experience(cv.experiences, TODAY)
    document = build_ats_document(cv)
    document.summary = "Engineer with **backend focus. Served 987 banks.** Builds tools."
    enforce_fidelity(document, cv, cv_facts(cv, years), [])
    assert document.summary == "Engineer with **backend focus.** Builds tools."
