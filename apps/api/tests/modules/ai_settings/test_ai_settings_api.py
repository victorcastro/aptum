import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from support.factories import FakeSession, actor

from aptum_api.ai import providers
from aptum_api.core.config import get_settings
from aptum_api.core.data_dir import data_path
from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.core.encryption import KEY_FILE
from aptum_api.core.exceptions import AptumError, ConflictError
from aptum_api.main import app
from aptum_api.modules.ai_settings.repository import AiSettingsRepository
from aptum_api.modules.ai_settings.service import AiSettingsService

URL = "/users/me/ai-settings"
API_KEY = "sk-example-0000000000000abcd"
OTHER_KEY = "sk-example-0000000000000wxyz"
EMPTY = {"provider": None, "model": None, "api_key_hint": None, "is_enabled": False}


@pytest.fixture
def world(monkeypatch, tmp_path):
    monkeypatch.setenv("APTUM_DATA_DIR", str(tmp_path))
    get_settings.cache_clear()
    state = SimpleNamespace(
        saved={}, user=actor(user_id=7), db=FakeSession(), requests=[]
    )
    state.respond = lambda request: httpx.Response(200, json={})

    def handle(request):
        state.requests.append(request)
        return state.respond(request)

    monkeypatch.setattr(providers, "transport", lambda: httpx.MockTransport(handle))
    monkeypatch.setattr(
        AiSettingsRepository, "find", lambda self, user_id: state.saved.get(user_id)
    )
    monkeypatch.setattr(
        AiSettingsRepository,
        "add",
        lambda self, row: state.saved.update({row.user_id: row}),
    )
    monkeypatch.setattr(
        AiSettingsRepository, "delete", lambda self, row: state.saved.pop(row.user_id)
    )
    app.dependency_overrides[get_db] = lambda: state.db
    app.dependency_overrides[get_current_user] = lambda: state.user
    state.client = TestClient(app)
    yield state
    app.dependency_overrides.clear()
    monkeypatch.undo()
    get_settings.cache_clear()


def save(world, provider="anthropic", api_key=API_KEY, model="example-model"):
    body = {"provider": provider, "model": model}
    if api_key is not None:
        body["api_key"] = api_key
    return world.client.put(URL, json=body)


def listing(world, provider, api_key=API_KEY):
    body = {"provider": provider}
    if api_key is not None:
        body["api_key"] = api_key
    return world.client.post(f"{URL}/models", json=body)


def test_nothing_is_saved_at_first(world):
    assert world.client.get(URL).json() == EMPTY
    assert AiSettingsService(world.db).credentials(7) is None


def test_the_key_is_stored_encrypted_and_never_returned(world):
    response = save(world, api_key=f"  {API_KEY} ")
    assert response.json() == {
        "provider": "anthropic",
        "model": "example-model",
        "api_key_hint": "abcd",
        "is_enabled": True,
    }
    assert world.client.get(URL).json() == response.json()
    assert API_KEY not in world.saved[7].api_key_encrypted
    assert data_path(KEY_FILE).stat().st_mode & 0o777 == 0o600
    credentials = AiSettingsService(world.db).credentials(7)
    assert credentials.model == "example-model"
    assert credentials.api_key.get_secret_value() == API_KEY
    assert API_KEY not in repr(credentials)


def test_each_user_has_their_own_key(world):
    save(world)
    world.user = actor(user_id=8)
    assert world.client.get(URL).json() == EMPTY
    world.client.delete(URL)
    assert 7 in world.saved


def test_the_key_is_replaced_and_removed(world):
    save(world)
    assert save(world, "openai", OTHER_KEY).json()["api_key_hint"] == "wxyz"
    assert world.client.delete(URL).status_code == 204
    assert world.saved == {}


def test_the_model_changes_without_typing_the_key_again(world):
    save(world)
    response = save(world, api_key=None, model="another-model")
    assert response.json() == {
        "provider": "anthropic",
        "model": "another-model",
        "api_key_hint": "abcd",
        "is_enabled": True,
    }
    assert world.requests[-1].headers["authorization"] == f"Bearer {API_KEY}"


def switch(world, is_enabled):
    return world.client.patch(URL, json={"is_enabled": is_enabled})


def test_ai_is_turned_off_and_on_without_losing_the_key(world):
    save(world)
    world.requests.clear()
    off = switch(world, False)
    assert off.json() == {
        "provider": "anthropic",
        "model": "example-model",
        "api_key_hint": "abcd",
        "is_enabled": False,
    }
    with pytest.raises(AptumError, match="turned off"):
        AiSettingsService(world.db).credentials(7)
    assert switch(world, True).json()["is_enabled"] is True
    assert AiSettingsService(world.db).credentials(7).api_key.get_secret_value() == API_KEY
    assert world.requests == []


def test_a_new_model_does_not_turn_ai_on(world):
    save(world)
    switch(world, False)
    assert save(world, api_key=None, model="another-model").json()["is_enabled"] is False


def test_ai_cannot_be_switched_without_a_key(world):
    response = switch(world, True)
    assert response.status_code == 400
    assert "Save your AI API key" in response.json()["detail"]
    assert world.saved == {}


@pytest.mark.parametrize(
    "call",
    [
        lambda world: save(world, "openai", None),
        lambda world: listing(world, "openai", None),
    ],
)
def test_a_saved_key_is_never_sent_to_another_provider(world, call):
    save(world)
    world.requests.clear()
    response = call(world)
    assert response.status_code == 400
    assert response.json() == {"detail": "Enter the API key of this provider"}
    assert world.requests == []


@pytest.mark.parametrize(
    ("provider", "url", "header", "payload"),
    [
        (
            "openai",
            "https://api.openai.com/v1/responses",
            ("authorization", f"Bearer {API_KEY}"),
            {
                "model": "example-model",
                "input": "Reply with OK.",
                "max_output_tokens": 16,
                "store": False,
            },
        ),
        (
            "anthropic",
            "https://api.anthropic.com/v1/messages",
            ("anthropic-version", "2026-10-21"),
            {
                "model": "example-model",
                "max_tokens": 16,
                "messages": [{"role": "user", "content": "Reply with OK."}],
            },
        ),
        (
            "google",
            "https://generativelanguage.googleapis.com/v1beta/models/example-model:generateContent",
            ("x-goog-api-key", API_KEY),
            {
                "contents": [{"parts": [{"text": "Reply with OK."}]}],
                "generationConfig": {"maxOutputTokens": 16},
            },
        ),
        (
            "deepseek",
            "https://api.deepseek.com/chat/completions",
            ("authorization", f"Bearer {API_KEY}"),
            {
                "model": "example-model",
                "max_tokens": 16,
                "messages": [{"role": "user", "content": "Reply with OK."}],
            },
        ),
    ],
)
def test_the_model_is_tested_before_saving(world, provider, url, header, payload):
    assert save(world, provider).status_code == 200
    [request] = world.requests
    assert str(request.url) == url
    assert request.headers[header[0]] == header[1]
    assert json.loads(request.content) == payload


@pytest.mark.parametrize(
    ("status", "body", "detail"),
    [
        (401, {}, "rejected this API key"),
        (
            400,
            {"error": {"code": 400, "details": [{"reason": "API_KEY_INVALID"}]}},
            "rejected this API key",
        ),
        (400, {"error": {"message": "Your credit balance is too low"}}, "no credit"),
        (402, {}, "no credit"),
        (429, {"error": {"code": "credit_balance_exhausted"}}, "no credit"),
        (429, {}, "limiting this key"),
        (403, {}, "permissions"),
        (404, {"error": {"message": f"secret {API_KEY}"}}, "model is not available"),
        (529, {}, "having problems"),
        (302, {}, "did not accept"),
        (200, {"status": "failed"}, "model is not available"),
    ],
)
def test_a_provider_failure_saves_nothing(world, status, body, detail, caplog):
    world.respond = lambda request: httpx.Response(
        status, json=body, headers={"location": "https://example.com"}
    )
    response = save(world)
    assert response.status_code == 400
    assert detail in response.json()["detail"]
    assert API_KEY not in response.text
    assert API_KEY not in caplog.text
    assert world.saved == {}
    assert len(world.requests) == 1


def test_an_unreachable_provider_is_reported(world):
    def refuse(request):
        raise httpx.ConnectTimeout("timeout", request=request)

    world.respond = refuse
    assert save(world).json() == {
        "detail": "Could not reach Anthropic; try again later"
    }
    assert world.saved == {}


def test_an_unexpected_model_list_is_reported(world):
    world.respond = lambda request: httpx.Response(200, json={"other": []})
    assert "unexpected response" in listing(world, "openai").json()["detail"]
    world.respond = lambda request: httpx.Response(200, text="not json")
    assert "unexpected response" in listing(world, "deepseek").json()["detail"]


def test_openai_models_are_sorted_filtered_and_preselected(world):
    ids = [
        "old-mini",
        "text-embedding-9",
        "gpt-9-realtime",
        "gpt-9",
        "gpt-9-mini-2030-01-01",
        "o9-mini-deep-research",
    ]
    data = [
        {"id": model_id, "created": created} for created, model_id in enumerate(ids)
    ]
    world.respond = lambda request: httpx.Response(
        200, json={"data": data, "has_more": False}
    )
    body = listing(world, "openai").json()
    assert [model["id"] for model in body["models"]] == [
        "o9-mini-deep-research",
        "gpt-9-mini-2030-01-01",
        "gpt-9",
        "old-mini",
    ]
    assert body["preselected"] == "gpt-9-mini-2030-01-01"


def test_anthropic_follows_pages_and_preselects_the_newest_sonnet(world):
    def respond(request):
        if "after_id" not in request.url.params:
            data = [{"id": "claude-opus-9", "display_name": "Claude Opus 9"}]
            return httpx.Response(
                200, json={"data": data, "has_more": True, "last_id": "claude-opus-9"}
            )
        assert request.url.params["after_id"] == "claude-opus-9"
        data = [{"id": "claude-sonnet-9"}, {"id": "claude-sonnet-8"}]
        return httpx.Response(
            200, json={"data": data, "has_more": False, "last_id": "claude-sonnet-8"}
        )

    world.respond = respond
    body = listing(world, "anthropic").json()
    assert body["models"][0] == {"id": "claude-opus-9", "name": "Claude Opus 9"}
    assert len(body["models"]) == 3
    assert body["preselected"] == "claude-sonnet-9"
    assert all(API_KEY not in str(request.url) for request in world.requests)


def test_google_follows_pages_and_preselects_the_newest_flash(world):
    def model(name, method="generateContent"):
        return {"name": f"models/{name}", "supportedGenerationMethods": [method]}

    def respond(request):
        if "pageToken" not in request.url.params:
            first = [
                model("gemini-8-flash"),
                model("gemini-9-flash-lite"),
                model("embed-9", "embedContent"),
            ]
            return httpx.Response(200, json={"models": first, "nextPageToken": "next"})
        second = [
            model("gemini-9-flash-image"),
            model("gemini-9.5-flash-preview"),
            model("gemini-9.5-flash"),
        ]
        return httpx.Response(200, json={"models": second})

    world.respond = respond
    body = listing(world, "google").json()
    assert "embed-9" not in [item["id"] for item in body["models"]]
    assert len(body["models"]) == 5
    assert body["preselected"] == "gemini-9.5-flash"


@pytest.mark.parametrize(
    ("ids", "preselected"),
    [
        (["example-pro", "example-flash"], "example-flash"),
        (["example-pro", "example-chat"], "example-chat"),
        (["example-pro", "example-max"], "example-pro"),
        ([], None),
    ],
)
def test_deepseek_preselects_a_cheaper_family(world, ids, preselected):
    world.respond = lambda request: httpx.Response(
        200, json={"data": [{"id": model_id} for model_id in ids]}
    )
    assert listing(world, "deepseek").json()["preselected"] == preselected
    assert str(world.requests[0].url) == "https://api.deepseek.com/models"


def test_the_saved_key_lists_the_models_of_its_provider(world):
    save(world)
    world.respond = lambda request: httpx.Response(
        200, json={"data": [], "has_more": False}
    )
    assert listing(world, "anthropic", None).status_code == 200
    assert world.requests[-1].headers["authorization"] == f"Bearer {API_KEY}"


@pytest.mark.parametrize(
    "body",
    [
        {"provider": "other", "model": "m", "api_key": API_KEY},
        {"provider": "openai", "model": "m", "api_key": "tiny-key"},
        {
            "provider": "openai",
            "model": "m",
            "api_key": "sk-example with spaces inside",
        },
        {"provider": "openai", "model": "m", "api_key": "sk-example-ñññññññññññññ"},
        {"provider": "openai", "model": "../files", "api_key": API_KEY},
        {"provider": "openai", "api_key": API_KEY},
    ],
)
def test_invalid_values_are_rejected_without_echoing_them(world, body):
    response = world.client.put(URL, json=body)
    assert response.status_code == 422
    assert body["api_key"] not in response.text
    assert world.requests == []
    assert world.saved == {}


def test_a_lost_encryption_key_asks_to_save_again(world):
    save(world)
    data_path(KEY_FILE).unlink()
    with pytest.raises(ConflictError):
        AiSettingsService(world.db).credentials(7)


def test_an_unwritable_data_directory_is_reported_before_calling_the_provider(
    world, monkeypatch, tmp_path
):
    (tmp_path / "file").write_text("")
    monkeypatch.setenv("APTUM_DATA_DIR", str(tmp_path / "file"))
    get_settings.cache_clear()
    assert save(world).status_code == 503
    assert world.requests == []
    assert world.saved == {}
