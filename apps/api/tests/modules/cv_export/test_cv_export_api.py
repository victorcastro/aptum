"""CV endpoints: basic (the ATS pipeline) is the default; the saved preference or `?template=` picks another.

The golden files were produced by the original code from the same synthetic CV, so they pin
the legacy templates' output for `?template=`. The skills are grouped by
`cv_skills.category_id` (the catalog `skills.category` is gone)."""

from io import BytesIO
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader
from support.factories import base_cv
from support.pdf import pdf_text

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.cvs.service import CVService

GOLDEN = Path(__file__).parent / "golden"


@pytest.fixture
def cv(monkeypatch):
    cv = base_cv()
    monkeypatch.setattr(CVService, "get_or_create", lambda self, user_id: cv)
    return cv


@pytest.fixture
def client(cv):
    app.dependency_overrides[get_current_user] = lambda: type("U", (), {"id": cv.user_id})()
    app.dependency_overrides[get_db] = lambda: None
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_default_export_is_basic_without_a_saved_template(client):
    response = client.get("/cvs/current/export")
    assert response.status_code == 200
    text = pdf_text(response.content)
    assert "LLMs & AI: OpenAI API, RAG" in text and "TECHNICAL SKILLS" not in text


def test_default_export_uses_the_saved_template(client, cv):
    cv.preferred_template = "modern"
    text = pdf_text(client.get("/cvs/current/export").content)
    assert text == (GOLDEN / "legacy_modern.txt").read_text()


def test_explicit_template_overrides_the_saved_one(client, cv):
    cv.preferred_template = "modern"
    text = pdf_text(client.get("/cvs/current/export", params={"template": "basic"}).content)
    assert "LLMs & AI: OpenAI API, RAG" in text and "TECHNICAL SKILLS" not in text


def test_docx_export_returns_an_editable_word_file(client, cv):
    cv.preferred_template = "basic"
    response = client.get("/cvs/current/export", params={"format": "docx"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    assert response.headers["content-disposition"].endswith('.docx"')
    assert response.content.startswith(b"PK")


def test_markdown_export_returns_the_cv_as_text(client, cv):
    response = client.get("/cvs/current/export/markdown")
    assert response.status_code == 200
    body = response.json()
    assert body["filename"].startswith("CV-") and "-Alex_Rivera-" in body["filename"]
    assert body["filename"].endswith(".md")
    assert body["content"].startswith("# Alex Rivera\n")


def test_unknown_export_format_is_rejected(client):
    assert client.get("/cvs/current/export", params={"format": "xml"}).status_code == 422


def test_templates_list_basic_first_and_selected_by_default(client):
    templates = client.get("/cvs/current/export/templates").json()
    assert [t["id"] for t in templates] == ["basic", "modern"]
    assert [t["selected"] for t in templates] == [True, False]


def test_saved_template_is_the_selected_one(client, cv):
    cv.preferred_template = "modern"
    templates = client.get("/cvs/current/export/templates").json()
    assert [(t["id"], t["selected"]) for t in templates] == [("basic", False), ("modern", True)]
    assert client.get("/cvs/current/export/settings").json() == {"template_id": "modern"}


def test_basic_can_be_saved_as_the_default(client, cv, monkeypatch):
    cv.preferred_template = "modern"

    def save(self, saved_cv, template_id):
        saved_cv.preferred_template = template_id
        return saved_cv

    monkeypatch.setattr(CVService, "set_preferred_template", save)
    response = client.patch("/cvs/current/export/settings", json={"template_id": "basic"})
    assert response.status_code == 200
    assert response.json() == {"template_id": "basic"}
    assert cv.preferred_template == "basic"


def test_saving_an_unknown_template_is_404(client):
    assert client.patch("/cvs/current/export/settings", json={"template_id": "nope"}).status_code == 404


def test_explicit_template_renders_the_legacy_layout_unchanged(client):
    response = client.get("/cvs/current/export", params={"template": "modern"})
    assert pdf_text(response.content) == (GOLDEN / "legacy_modern.txt").read_text()


def test_languages_section_matches_between_templates(client):
    default = pdf_text(client.get("/cvs/current/export").content)
    explicit = pdf_text(client.get("/cvs/current/export", params={"template": "modern"}).content)
    for text in (default, explicit):
        assert "Spanish - Native" in text
        assert "English - C1" in text


@pytest.mark.parametrize("params", [{}, {"template": "modern"}])
def test_every_template_is_a4(client, params):
    page = PdfReader(BytesIO(client.get("/cvs/current/export", params=params).content)).pages[0]
    assert (round(float(page.mediabox.width)), round(float(page.mediabox.height))) == (595, 842)


def test_classic_template_is_gone(client):
    assert client.get("/cvs/current/export", params={"template": "classic"}).status_code == 404


def test_unknown_template_is_404(client):
    assert client.get("/cvs/current/export", params={"template": "nope"}).status_code == 404


def test_report_and_export(client):
    body = {"job_description": "AI Engineer with Python, RAG and Kubernetes"}
    report = client.post("/cvs/current/export/ats/report", json=body)
    assert report.status_code == 200
    data = report.json()
    assert data["page_count"] <= 2
    assert data["years_of_experience"]["total"] >= 1
    assert data["skills"][0] == {"category": "LLMs & AI", "names": ["RAG", "OpenAI API"]}
    assert data["fidelity_issues"] == []
    assert data["keyword_coverage"]["missing"] == ["Kubernetes"]
    assert any(w["code"] == "missing_metric" for w in data["warnings"])

    pdf = client.post("/cvs/current/export/ats", json=body)
    assert pdf.status_code == 200 and pdf.headers["content-type"] == "application/pdf"
    assert "SKILLS" in pdf_text(pdf.content)


def test_report_without_offer_has_no_keyword_coverage(client):
    data = client.post("/cvs/current/export/ats/report", json={}).json()
    assert data["keyword_coverage"] is None


@pytest.mark.parametrize("params", [{}, {"template": "modern"}])
def test_availability_line_sits_in_the_header_and_never_mentions_sponsorship(client, cv, params):
    cv.work_authorization = "requires_sponsorship"
    cv.work_authorization_country = "PE"
    cv.work_preferences = ["relocation"]
    lines = [line.strip() for line in pdf_text(client.get("/cvs/current/export", params=params).content).splitlines()]
    assert lines[2] == "Based in Canada | Open to relocation"
    assert not any("sponsorship" in line.lower() for line in lines)
