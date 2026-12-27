
import pytest
from pydantic import ValidationError
from support.factories import link

from aptum_api.modules.cvs.schemas import MAX_LINKS, CVUpdate

GITHUB = "https://github.com/example-alex"
LINKEDIN = "https://www.linkedin.com/in/example-alex"


def test_cv_update_accepts_work_preferences_and_timezone_label():
    data = CVUpdate(work_preferences=["remote", "hybrid", "remote"], timezone_label="  CET ")
    assert data.model_dump(exclude_unset=True) == {"work_preferences": ["remote", "hybrid"], "timezone_label": "CET"}
    assert CVUpdate(timezone_label="").timezone_label is None
    assert CVUpdate(work_preferences=[]).work_preferences == []


@pytest.mark.parametrize(
    "body",
    [{"work_preferences": ["anywhere"]}, {"work_preferences": None}, {"timezone_label": "X" * 17}],
)
def test_cv_update_rejects_bad_values(body):
    with pytest.raises(ValidationError):
        CVUpdate(**body)


def test_update_accepts_links_and_dumps_plain_dicts():
    data = CVUpdate(links=[link("linkedin", LINKEDIN), link("other", "https://medium.com/@alex")])
    dumped = data.model_dump(exclude_unset=True)["links"]
    assert dumped[0]["url"] == LINKEDIN and dumped[0]["visible"] is True


@pytest.mark.parametrize(
    "links",
    [
        [link("linkedin", GITHUB)],
        [link("github", LINKEDIN)],
        [link("linkedin", LINKEDIN), link("linkedin", LINKEDIN)],
        [link("other", "javascript:alert(1)")],
        [link("other", f"https://example.com/{i}") for i in range(MAX_LINKS + 1)],
    ],
)
def test_update_rejects_bad_links(links):
    with pytest.raises(ValidationError):
        CVUpdate(links=links)


def test_update_rejects_null_links():
    with pytest.raises(ValidationError):
        CVUpdate(links=None)
