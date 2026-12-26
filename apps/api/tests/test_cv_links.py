from datetime import date

import pytest
from conftest import pdf_text
from factories import base_cv
from pydantic import ValidationError

from aptum_api.modules.cv_export.ats.pipeline import generate_ats_cv
from aptum_api.modules.cv_export.document import build_cv_data
from aptum_api.modules.cv_export.links import visible_link_urls
from aptum_api.modules.cv_export.templates.modern import ModernTemplate
from aptum_api.modules.cvs.schemas import MAX_LINKS, CVUpdate

GITHUB = "https://github.com/example-alex"
LINKEDIN = "https://www.linkedin.com/in/example-alex"


def _link(kind, url, visible=True):
    return {"kind": kind, "url": url, "visible": visible}


def test_hidden_link_is_left_out_of_both_cv_templates():
    cv = base_cv(links=[_link("linkedin", LINKEDIN), _link("github", GITHUB, visible=False)])
    assert visible_link_urls(cv) == [LINKEDIN]
    assert GITHUB not in pdf_text(ModernTemplate().render(build_cv_data(cv)))
    assert GITHUB not in pdf_text(generate_ats_cv(cv, today=date(2026, 10, 1)).pdf)


def test_no_links_or_all_hidden_prints_no_links_line():
    for links in ([], [_link("github", GITHUB, visible=False)]):
        assert visible_link_urls(base_cv(links=links)) == []


def test_visible_defaults_to_true_and_repeated_urls_print_once():
    cv = base_cv(links=[{"kind": "github", "url": GITHUB}, _link("other", GITHUB)])
    assert visible_link_urls(cv) == [GITHUB]


def test_update_accepts_links_and_dumps_plain_dicts():
    data = CVUpdate(links=[_link("linkedin", LINKEDIN), _link("other", "https://medium.com/@alex")])
    dumped = data.model_dump(exclude_unset=True)["links"]
    assert dumped[0]["url"] == LINKEDIN and dumped[0]["visible"] is True


@pytest.mark.parametrize(
    "links",
    [
        [_link("linkedin", GITHUB)],
        [_link("github", LINKEDIN)],
        [_link("linkedin", LINKEDIN), _link("linkedin", LINKEDIN)],
        [_link("other", "javascript:alert(1)")],
        [_link("other", f"https://example.com/{i}") for i in range(MAX_LINKS + 1)],
    ],
)
def test_update_rejects_bad_links(links):
    with pytest.raises(ValidationError):
        CVUpdate(links=links)


def test_update_rejects_null_links():
    with pytest.raises(ValidationError):
        CVUpdate(links=None)
