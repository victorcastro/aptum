import json
import socket
import time
from threading import Event, Thread
from types import SimpleNamespace
from typing import Literal

import httpx
import pytest
from pydantic import BaseModel, Field

from aptum_api.ai import providers
from aptum_api.ai.generation import InvalidGenerationError, StructuredModel
from aptum_api.ai.json_schema import count_unions, portable_schema
from aptum_api.ai.provider_model import BLANK_TEXT_RULE, ProviderModel
from aptum_api.common.enums import AiProvider
from aptum_api.modules.cv_import.extraction import ExtractedCV

API_KEY = "sk-example-0000000000000abcd"
PROMPT = "private prompt"
ANSWER = "private answer"
PROVIDERS = ["openai", "anthropic", "google", "deepseek"]


class Item(BaseModel):
    title: str = Field(default="none", max_length=20)
    kind: Literal["only"]


class Example(BaseModel):
    name: str | None
    year: int | None = Field(ge=1900)
    items: list[Item]


VALID = {"name": "Ana", "year": 2020, "items": [{"title": "One", "kind": "only"}]}
NULLABLE_TEXT = {"anyOf": [{"type": "string"}, {"type": "null"}]}
SCHEMA = {
    "type": "object",
    "properties": {
        "name": NULLABLE_TEXT,
        "year": {"anyOf": [{"type": "integer"}, {"type": "null"}]},
        "items": {"type": "array", "items": {"$ref": "#/$defs/Item"}},
    },
    "required": ["name", "year", "items"],
    "additionalProperties": False,
    "$defs": {
        "Item": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "kind": {"type": "string", "enum": ["only"]},
            },
            "required": ["title", "kind"],
            "additionalProperties": False,
        }
    },
}


def message(*content, status="completed", **extra):
    output = [
        {"type": "reasoning", "summary": []},
        {"type": "message", "content": list(content)},
    ]
    return {"status": status, "output": output, **extra}


def answer(provider, text):
    if provider == "anthropic":
        content = [
            {"type": "thinking", "thinking": "x"},
            {"type": "text", "text": text},
        ]
        return {"stop_reason": "end_turn", "content": content}
    if provider == "google":
        parts = [{"text": "x", "thought": True}, {"text": text}]
        return {"candidates": [{"finishReason": "STOP", "content": {"parts": parts}}]}
    return message({"type": "output_text", "text": text})


@pytest.fixture
def world(monkeypatch):
    state = SimpleNamespace(requests=[])

    def handle(request):
        state.requests.append(request)
        return state.respond(request)

    def reply(body, status=200):
        state.respond = lambda request: httpx.Response(status, json=body)

    state.reply = reply
    monkeypatch.setattr(providers, "transport", lambda: httpx.MockTransport(handle))
    return state


def generate(provider, schema=Example):
    model: StructuredModel = ProviderModel(
        AiProvider(provider), "example-model", API_KEY
    )
    return model.generate(system="Rules", prompt=PROMPT, schema=schema)


def failure(provider, error, caplog):
    with pytest.raises(error) as caught:
        generate(provider)
    exception = caught.value
    seen = caplog.text
    while exception is not None:
        seen += str(exception) + repr(exception)
        exception = exception.__context__
    for secret in (API_KEY, PROMPT, ANSWER):
        assert secret not in seen
    return caught.value.detail


@pytest.mark.parametrize(
    ("provider", "url", "payload"),
    [
        (
            "openai",
            "https://api.openai.com/v1/responses",
            {
                "model": "example-model",
                "instructions": "Rules",
                "input": PROMPT,
                "store": False,
                "text": {
                    "format": {
                        "type": "json_schema",
                        "name": "result",
                        "strict": True,
                        "schema": SCHEMA,
                    }
                },
            },
        ),
        (
            "anthropic",
            "https://api.anthropic.com/v1/messages",
            {
                "model": "example-model",
                "max_tokens": 32000,
                "system": "Rules",
                "messages": [{"role": "user", "content": PROMPT}],
                "output_config": {"format": {"type": "json_schema", "schema": SCHEMA}},
            },
        ),
        (
            "google",
            "https://generativelanguage.googleapis.com/v1beta/models/example-model:generateContent",
            {
                "systemInstruction": {"parts": [{"text": "Rules"}]},
                "contents": [{"role": "user", "parts": [{"text": PROMPT}]}],
                "generationConfig": {
                    "responseFormat": {
                        "text": {"mimeType": "APPLICATION_JSON", "schema": SCHEMA}
                    }
                },
            },
        ),
        (
            "deepseek",
            "https://api.deepseek.com/responses",
            {
                "model": "example-model",
                "instructions": "Rules",
                "input": PROMPT,
                "max_output_tokens": 32000,
                "reasoning": {"effort": "low"},
                "text": {
                    "format": {
                        "type": "json_schema",
                        "name": "result",
                        "schema": SCHEMA,
                    }
                },
            },
        ),
    ],
)
def test_each_provider_gets_its_native_format(world, provider, url, payload):
    world.reply(answer(provider, json.dumps(VALID)))
    assert generate(provider) == Example.model_validate(VALID)
    [request] = world.requests
    assert str(request.url) == url
    assert json.loads(request.content) == payload
    assert API_KEY in str(request.headers.raw)
    assert request.extensions["timeout"]["read"] == 130


@pytest.mark.parametrize(("seconds", "read", "connect"), [(4.0, 4, 4), (60.0, 60, 10), (500.0, 130, 10)])
def test_a_call_can_have_less_time(world, seconds, read, connect):
    world.reply(answer("openai", json.dumps(VALID)))
    model = ProviderModel(AiProvider.openai, "example-model", API_KEY)
    model.generate(system="Rules", prompt=PROMPT, schema=Example, max_seconds=seconds)
    timeout = world.requests[0].extensions["timeout"]
    assert (timeout["read"], timeout["connect"]) == (read, connect)


def test_the_other_calls_keep_their_timeout(world):
    world.reply({"data": []})
    providers.ProviderClient(AiProvider.deepseek, API_KEY).list_models()
    assert world.requests[0].extensions["timeout"]["read"] == 30


def cv(missing):
    experience = dict.fromkeys(
        ("company", "city", "country_code", "description"), missing
    )
    dates = dict.fromkeys(("start_year", "start_month", "end_year", "end_month"))
    texts = ("first_name", "last_name", "headline", "summary", "phone")
    return {
        **dict.fromkeys((*texts, "contact_email", "country_code"), missing),
        "links": [""],
        "experiences": [
            {
                "position": "",
                **experience,
                **dates,
                "is_current": True,
                "functions": [],
                "skills": [],
            }
        ],
        "educations": [],
        "skill_groups": [{"name": missing, "skills": ["Python"]}],
        "languages": [],
        "certifications": [],
        "projects": [],
    }


@pytest.mark.parametrize("provider", PROVIDERS)
def test_a_cv_is_read_with_its_missing_values(world, provider):
    missing = "" if provider == "anthropic" else None
    world.reply(answer(provider, json.dumps(cv(missing))))
    assert generate(provider, ExtractedCV) == ExtractedCV.model_validate(cv(None))


def test_anthropic_gets_a_cv_schema_within_its_union_limit(world):
    assert count_unions(portable_schema(ExtractedCV)) > 16
    world.reply(answer("anthropic", json.dumps(cv(""))))
    generate("anthropic", ExtractedCV)
    payload = json.loads(world.requests[0].content)
    schema = payload["output_config"]["format"]["schema"]
    assert count_unions(schema) <= 16
    assert schema["properties"]["first_name"] == {"type": "string"}
    assert "first_name" in schema["required"]
    assert payload["system"].endswith(BLANK_TEXT_RULE)


def google(reason):
    return {"candidates": [{"finishReason": reason}]}


@pytest.mark.parametrize(
    ("provider", "body", "detail"),
    [
        (
            "openai",
            message(
                status="incomplete", incomplete_details={"reason": "max_output_tokens"}
            ),
            "cut off",
        ),
        (
            "deepseek",
            message(
                status="incomplete", incomplete_details={"reason": "content_filter"}
            ),
            "refused",
        ),
        ("openai", message({"type": "refusal", "refusal": ANSWER}), "refused"),
        ("anthropic", {"stop_reason": "max_tokens", "content": []}, "cut off"),
        (
            "anthropic",
            {"stop_reason": "model_context_window_exceeded", "content": []},
            "cut off",
        ),
        ("anthropic", {"stop_reason": "refusal", "content": []}, "refused"),
        (
            "anthropic",
            {"stop_reason": "schema_enforcement_failed", "content": []},
            "not valid",
        ),
        ("google", google("MAX_TOKENS"), "cut off"),
        ("google", google("SAFETY"), "refused"),
        ("google", google("OTHER"), "not valid"),
        ("google", google("STOP"), "empty"),
        ("google", {"promptFeedback": {"blockReason": "SAFETY"}}, "refused"),
        ("google", {}, "empty"),
    ],
)
def test_an_unfinished_answer_is_explained(world, provider, body, detail, caplog):
    world.reply(body)
    assert detail in failure(provider, InvalidGenerationError, caplog)


@pytest.mark.parametrize("provider", PROVIDERS)
@pytest.mark.parametrize(
    ("text", "detail"),
    [
        ("", "empty"),
        ("  \n", "empty"),
        (ANSWER, "not valid"),
        (f'{{"name": "{ANSWER}', "not valid"),
        (json.dumps([ANSWER]), "not valid"),
        (json.dumps({**VALID, "year": ANSWER}), "not valid"),
        (json.dumps({**VALID, "year": 1}), "not valid"),
    ],
)
def test_a_wrong_answer_is_rejected(world, provider, text, detail, caplog):
    world.reply(answer(provider, text))
    assert detail in failure(provider, InvalidGenerationError, caplog)


@pytest.mark.parametrize("provider", PROVIDERS)
@pytest.mark.parametrize(
    ("status", "text", "detail"),
    [
        (400, "json_schema is not supported by this model", "choose another one in AI Assistant"),
        (400, "Schema is too complex for compilation.", "choose another one in AI Assistant"),
        (400, "Something else", "did not accept the request"),
        (404, "Not found", "model is not available"),
        (401, "", "rejected this API key"),
        (402, "", "no credit"),
        (429, "", "limiting this key"),
        (503, "", "having problems"),
        (200, "", "unexpected response"),
    ],
)
def test_a_provider_failure_is_reported(world, provider, status, text, detail, caplog):
    body = {"error": {"message": f"{text} {API_KEY} {PROMPT}"}}
    if provider == "google" and status == 200:
        body = {"candidates": [{}]}
    world.reply(body, status)
    assert detail in failure(provider, providers.ProviderError, caplog)


def test_a_failed_response_is_a_provider_problem(world, caplog):
    world.reply({"status": "failed", "error": {"message": ANSWER}})
    assert "having problems" in failure("openai", providers.ProviderError, caplog)


def test_a_slow_provider_is_reported(world, caplog):
    def refuse(request):
        raise httpx.ReadTimeout("timeout", request=request)

    world.respond = refuse
    assert "took too long" in failure("google", providers.ProviderError, caplog)


def test_blank_lines_do_not_extend_the_time_limit(world, monkeypatch, caplog):
    clock = SimpleNamespace(now=0.0)

    def lines():
        for _ in range(5):
            clock.now += 50
            yield b"\n"
        yield json.dumps(answer("deepseek", json.dumps(VALID))).encode()

    monkeypatch.setattr(providers, "time", SimpleNamespace(monotonic=lambda: clock.now))
    world.respond = lambda request: httpx.Response(200, content=lines())
    assert "took too long" in failure("deepseek", providers.ProviderError, caplog)
    assert clock.now == 150


def test_the_key_is_not_shown():
    model = ProviderModel(AiProvider.openai, "example-model", API_KEY)
    assert API_KEY not in repr(model)
    assert API_KEY not in repr(providers.ProviderClient(AiProvider.openai, API_KEY))


@pytest.mark.parametrize("sent", [b"HTTP/1.1 200 OK\r\nContent-Length: 999\r\n\r\n{", b"HTTP/1.1 200 OK\r\nX-Slow: "])
def test_an_answer_that_arrives_in_pieces_cannot_pass_the_limit(monkeypatch, sent):
    finished = Event()
    server = socket.create_server(("127.0.0.1", 0))
    monkeypatch.setitem(providers.BASE_URLS, AiProvider.openai, f"http://127.0.0.1:{server.getsockname()[1]}")

    def serve():
        connection, _ = server.accept()
        with connection:
            connection.recv(65536)
            connection.sendall(sent)
            finished.wait(0.35)
            connection.sendall(b" ")
            finished.wait(5)

    thread = Thread(target=serve, daemon=True)
    thread.start()
    started = time.monotonic()
    model = ProviderModel(AiProvider.openai, "example-model", API_KEY)
    with pytest.raises(providers.ProviderError, match="took too long"):
        model.generate(system="Rules", prompt=PROMPT, schema=Example, max_seconds=0.5)
    assert time.monotonic() - started < 0.75
    finished.set()
    thread.join(5)
    server.close()
