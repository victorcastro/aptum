import json

import pytest

from aptum_api.modules.skills.categories import (
    DICTIONARY_PATH,
    get_dictionary,
    load_dictionary,
    lookup,
    skill_terms,
)


def test_lookup_is_case_insensitive_and_follows_aliases():
    assert lookup("openai").name == "OpenAI API"
    assert lookup("  DOCKER  ").name == "Docker"
    assert lookup("fast api").name == "FastAPI"
    assert lookup("Cobol") is None
    assert lookup("") is None


def test_skill_terms_adds_the_aliases_of_known_skills():
    assert "openai" in skill_terms("OpenAI API")
    assert skill_terms("Cobol") == ("Cobol",)


def test_dictionary_is_versioned():
    raw = json.loads(DICTIONARY_PATH.read_text())
    assert isinstance(raw["version"], int) and raw["version"] >= 1
    assert get_dictionary().version == raw["version"]


def test_dictionary_rejects_duplicate_terms(tmp_path):
    path = tmp_path / "dict.json"
    path.write_text(json.dumps({
        "version": 1,
        "categories": {"Backend": [{"name": "Docker"}], "Cloud & DevOps": [{"name": "docker"}]},
    }))
    with pytest.raises(ValueError, match="listed twice"):
        load_dictionary(path)
