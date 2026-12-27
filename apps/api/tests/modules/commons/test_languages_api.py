import pytest
from fastapi.testclient import TestClient

from aptum_api.core.dependencies import get_db
from aptum_api.main import app
from aptum_api.modules.commons.models import Language, LanguageLevel
from aptum_api.modules.commons.repository import CommonsRepository

LANGUAGES = {"en": "English", "es": "Spanish"}
LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2", "Native")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(
        CommonsRepository,
        "list_languages",
        lambda self: [Language(code=code, name=name) for code, name in LANGUAGES.items()],
    )
    monkeypatch.setattr(
        CommonsRepository,
        "list_language_levels",
        lambda self: [
            LanguageLevel(code=code, name=f"Level {code}", description="...", rank=rank)
            for rank, code in enumerate(LEVELS, start=1)
        ],
    )
    app.dependency_overrides[get_db] = lambda: None
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_commons_languages_endpoint(client):
    assert client.get("/commons/languages").json() == [
        {"code": "en", "name": "English"},
        {"code": "es", "name": "Spanish"},
    ]


def test_commons_language_levels_endpoint(client):
    levels = client.get("/commons/language-levels").json()
    assert [level["code"] for level in levels] == list(LEVELS)
    assert set(levels[0]) == {"code", "name", "description"}
