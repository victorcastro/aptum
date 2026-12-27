from io import BytesIO

from docx import Document
from docx.enum.text import WD_TAB_ALIGNMENT
from docx.oxml.ns import qn
from docx.shared import Pt
from support.factories import base_cv

from aptum_api.modules.cv_export.document import build_cv_data
from aptum_api.modules.cv_export.docx_render import render_cv_docx
from aptum_api.modules.cvs.models import Certification, Project

CERT_URL = "https://verify.example.dev/abc123"


def replace_cert(cert: Certification) -> Certification:
    return Certification(
        id=cert.id + 1,
        name=cert.name,
        issuing_organization=cert.issuing_organization,
        issue_date=cert.issue_date,
        show_credential_url=True,
        is_active=True,
    )


def test_projects_after_the_first_get_extra_space_before():
    cv = base_cv()
    first = cv.projects[0]
    cv.projects = [first, Project(id=first.id + 1, name="Second project", show_url=True, is_active=True)]
    names = [p for p in _render(cv).paragraphs if p.text in (first.name, "Second project")]
    assert names[0].paragraph_format.space_before is None
    assert names[1].paragraph_format.space_before == Pt(10)


def _render(cv):
    return Document(BytesIO(render_cv_docx(build_cv_data(cv))))


def _texts(document) -> list[str]:
    return [p.text for p in document.paragraphs]


def _hyperlinks(document) -> list[str]:
    rels = document.part.rels
    return [
        rels[h.get(qn("r:id"))].target_ref
        for p in document.paragraphs
        for h in p._p.findall(qn("w:hyperlink"))
    ]


def test_uses_only_native_structures():
    document = _render(base_cv())
    assert document.tables == []
    assert len(document.inline_shapes) == 0
    assert all(text.strip() for text in _texts(document))


def test_header_and_section_order():
    document = _render(base_cv())
    texts = _texts(document)
    assert texts[:5] == [
        "Alex Rivera",
        "Senior Software Engineer",
        "Based in Canada",
        "+1 555 0100 | alex.rivera@example.com",
        "linkedin.com/in/example-alex | github.com/example-alex",
    ]
    headings = [p.text for p in document.paragraphs if p.style.name == "Heading 1"]
    assert headings == [
        "SUMMARY",
        "TECHNICAL SKILLS",
        "EXPERIENCE",
        "PROJECTS",
        "EDUCATION",
        "CERTIFICATIONS",
        "LANGUAGES",
    ]


def test_dates_sit_after_a_tab_with_a_right_tab_stop():
    document = _render(base_cv())
    dated = [p for p in document.paragraphs if p.style.name == "CV Item" and "\t" in p.text]
    assert dated
    for paragraph in dated:
        title, dates = paragraph.text.split("\t")
        assert title and dates
        stops = paragraph.paragraph_format.tab_stops
        assert [s.alignment for s in stops] == [WD_TAB_ALIGNMENT.RIGHT]
        assert abs(stops[0].position - 18 * 360000) < 1000


def test_function_bullets_are_real_list_items():
    document = _render(base_cv())
    bullets = [p for p in document.paragraphs if p.style.name == "List Bullet"]
    assert any("RAG assistant" in p.text for p in bullets)
    assert not any(p.text.startswith("•") for p in document.paragraphs)


def test_institution_and_issuer_are_their_own_paragraph_below_the_title():
    texts = _texts(_render(base_cv()))
    degree = next(i for i, t in enumerate(texts) if t.startswith("BSc, Computer Science"))
    assert "Lakeside University" not in texts[degree]
    assert texts[degree + 1] == "Lakeside University"
    cert = next(i for i, t in enumerate(texts) if t.startswith("Cloud Practitioner"))
    assert texts[cert + 1].startswith("Example Cloud Institute")


def test_header_links_and_certification_link_are_real_hyperlinks():
    cv = base_cv()
    cv.certifications[0].credential_url = CERT_URL
    document = _render(cv)
    links = _hyperlinks(document)
    assert "https://github.com/example-alex" in links
    assert CERT_URL in links
    assert "Example Cloud Institute | Verify credential" in _texts(document)


def test_certifications_after_the_first_get_extra_space_before():
    cv = base_cv()
    cv.certifications = [cv.certifications[0], replace_cert(cv.certifications[0])]
    titles = [p for p in _render(cv).paragraphs if p.text.startswith("Cloud Practitioner")]
    assert titles[0].paragraph_format.space_before is None
    assert titles[1].paragraph_format.space_before == Pt(10)


def test_certification_link_hidden_when_toggled_off():
    cv = base_cv()
    cv.certifications[0].credential_url = CERT_URL
    cv.certifications[0].show_credential_url = False
    document = _render(cv)
    assert CERT_URL not in _hyperlinks(document)
    assert not any("Verify credential" in t for t in _texts(document))


def test_project_link_is_a_hyperlink_and_can_be_hidden():
    cv = base_cv()
    cv.projects[0].url = "https://github.com/example-alex/cli"
    assert "https://github.com/example-alex/cli" in _hyperlinks(_render(cv))
    cv.projects[0].show_url = False
    assert "https://github.com/example-alex/cli" not in _hyperlinks(_render(cv))


def test_inactive_language_is_not_printed():
    cv = base_cv()
    cv.languages[0].is_active = False
    name = cv.languages[0].language.name
    assert not any(name in t for t in _texts(_render(cv)))


def test_ampersand_and_long_titles_render():
    cv = base_cv()
    cv.experiences[0].position = "R&D Engineer & Lead " * 8
    document = _render(cv)
    assert any(t.startswith("R&D Engineer & Lead") for t in _texts(document))


def test_page_is_a4():
    section = _render(base_cv()).sections[0]
    assert round(section.page_width.cm, 1) == 21.0
    assert round(section.page_height.cm, 1) == 29.7
