import logging
import re
import time
from collections.abc import Callable
from concurrent.futures import Future
from dataclasses import dataclass, field
from threading import Thread

import httpx

from aptum_api.ai.schemas import (
    MODEL_ID_PATTERN,
    AiModel,
    AiModelsRead,
)
from aptum_api.common.enums import AiProvider
from aptum_api.core.exceptions import AptumError

logger = logging.getLogger(__name__)

TIMEOUT = httpx.Timeout(30.0, connect=10.0)
GENERATION_SECONDS = 130.0
STRUCTURED_OUTPUT_TERMS = (
    "schema",
    "json mode",
    "structured output",
    "output format",
    "output_config",
    "text.format",
    "response_format",
    "responseformat",
)
MAX_PAGES = 20
TEST_PROMPT = "Reply with OK."
TEST_OUTPUT_TOKENS = 16
ANTHROPIC_VERSION = "2026-10-21"
OPENAI_NON_TEXT_KINDS = (
    "embedding",
    "audio",
    "tts",
    "transcribe",
    "whisper",
    "image",
    "dall-e",
    "moderation",
)
OPENAI_NON_TEXT_KINDS += ("realtime", "video", "sora")

BASE_URLS = {
    AiProvider.openai: "https://api.openai.com/v1",
    AiProvider.anthropic: "https://api.anthropic.com/v1",
    AiProvider.google: "https://generativelanguage.googleapis.com/v1beta",
    AiProvider.deepseek: "https://api.deepseek.com",
}
PROVIDER_NAMES = {
    AiProvider.openai: "OpenAI",
    AiProvider.anthropic: "Anthropic",
    AiProvider.google: "Google",
    AiProvider.deepseek: "DeepSeek",
}


class ProviderError(AptumError):
    pass


def transport() -> httpx.BaseTransport | None:
    return None


def _generation_timeout(seconds: float) -> httpx.Timeout:
    return httpx.Timeout(min(30.0, seconds), connect=min(10.0, seconds), read=seconds)


def _auth_headers(provider: AiProvider, api_key: str) -> dict[str, str]:
    if provider == AiProvider.google:
        return {"x-goog-api-key": api_key}
    headers = {"Authorization": f"Bearer {api_key}"}
    if provider == AiProvider.anthropic:
        headers["anthropic-version"] = ANTHROPIC_VERSION
    return headers


def _error_fields(response: httpx.Response) -> tuple[set[str], str]:
    try:
        error = response.json()["error"]
        details = error.get("details")
        details = details if isinstance(details, list) else []
        codes = {error.get("code"), error.get("type")}
        codes |= {
            detail.get("reason") for detail in details if isinstance(detail, dict)
        }
        return {code for code in codes if isinstance(code, str)}, str(
            error.get("message", "")
        ).lower()
    except (ValueError, KeyError, TypeError, AttributeError):
        return set(), ""


def _failure(
    provider: AiProvider,
    response: httpx.Response,
    *,
    testing_model: bool,
    generating: bool,
) -> ProviderError:
    name = PROVIDER_NAMES[provider]
    status = response.status_code
    codes, message = _error_fields(response)
    logger.warning("%s answered %s", name, status)
    if status == 401 or "API_KEY_INVALID" in codes:
        return ProviderError(f"{name} rejected this API key; check it and try again")
    no_credit = {"insufficient_quota", "credit_balance_exhausted", "billing_error"}
    if status == 402 or codes & no_credit or "credit balance" in message:
        return ProviderError(f"Your {name} account has no credit left")
    if status == 403:
        return ProviderError(
            f"{name} does not allow this API key to do this; check its permissions"
        )
    if status == 429:
        return ProviderError(
            f"{name} is limiting this key: wait a moment, or check your credit"
        )
    if status >= 500:
        return ProviderError(f"{name} is having problems; try again later")
    if (
        generating
        and status in (400, 422)
        and any(term in message for term in STRUCTURED_OUTPUT_TERMS)
    ):
        return ProviderError(
            "This model cannot do this task; choose another one in AI Assistant"
        )
    if (testing_model and status in (400, 404, 422)) or (generating and status == 404):
        return ProviderError(
            "This model is not available with your key; choose another one"
        )
    return ProviderError(f"{name} did not accept the request")


def unexpected_response(provider: AiProvider) -> ProviderError:
    logger.warning("%s sent an unexpected response", PROVIDER_NAMES[provider])
    return ProviderError(
        f"{PROVIDER_NAMES[provider]} sent an unexpected response; try again later"
    )


def _read(response: httpx.Response, deadline: float | None) -> httpx.Response:
    content = bytearray()
    for chunk in response.iter_bytes():
        content += chunk
        if deadline is not None and time.monotonic() > deadline:
            raise httpx.ReadTimeout("The answer took too long")
    return httpx.Response(response.status_code, content=bytes(content))


def _within[T](seconds: float, action: Callable[[], T]) -> T:
    outcome: Future[T] = Future()

    def run() -> None:
        try:
            outcome.set_result(action())
        except BaseException as exc:  # noqa: BLE001
            outcome.set_exception(exc)

    Thread(target=run, daemon=True).start()
    try:
        return outcome.result(seconds)
    except TimeoutError:
        raise httpx.ReadTimeout("The answer took too long") from None


@dataclass
class ProviderClient:
    provider: AiProvider
    api_key: str = field(repr=False)

    def _request(
        self,
        method: str,
        path: str,
        *,
        testing_model: bool = False,
        generating: bool = False,
        seconds: float = GENERATION_SECONDS,
        **options,
    ) -> dict:
        timeout = _generation_timeout(seconds) if generating else TIMEOUT
        deadline = time.monotonic() + seconds if generating else None

        def send() -> httpx.Response:
            with (
                httpx.Client(
                    timeout=timeout, follow_redirects=False, transport=transport()
                ) as client,
                client.stream(
                    method,
                    f"{BASE_URLS[self.provider]}{path}",
                    headers=_auth_headers(self.provider, self.api_key),
                    **options,
                ) as stream,
            ):
                return _read(stream, deadline)

        try:
            response = _within(seconds, send) if generating else send()
        except httpx.ReadTimeout:
            name = PROVIDER_NAMES[self.provider]
            logger.warning("%s took too long to answer", name)
            raise ProviderError(f"{name} took too long to answer; try again, or choose a faster model in AI Assistant") from None
        except httpx.HTTPError as exc:
            name = PROVIDER_NAMES[self.provider]
            logger.warning("%s could not be reached: %s", name, type(exc).__name__)
            raise ProviderError(f"Could not reach {name}; try again later") from None
        if not response.is_success:
            raise _failure(
                self.provider,
                response,
                testing_model=testing_model,
                generating=generating,
            )
        try:
            body = response.json()
        except ValueError:
            raise unexpected_response(self.provider) from None
        if not isinstance(body, dict):
            raise unexpected_response(self.provider)
        return body

    def generate(self, path: str, payload: dict, max_seconds: float | None = None) -> dict:
        seconds = GENERATION_SECONDS if max_seconds is None else min(GENERATION_SECONDS, max_seconds)
        return self._request("POST", path, generating=True, seconds=seconds, json=payload)

    def _pages(
        self, params: dict, next_params: Callable[[dict], dict | None]
    ) -> list[dict]:
        bodies = []
        following: dict | None = {}
        while following is not None and len(bodies) < MAX_PAGES:
            body = self._request("GET", "/models", params={**params, **following})
            bodies.append(body)
            following = next_params(body)
        return bodies

    def list_models(self) -> AiModelsRead:
        try:
            models, preselected = _LISTERS[self.provider](self)
            models = [
                model for model in models if re.fullmatch(MODEL_ID_PATTERN, model.id)
            ]
        except (KeyError, TypeError, AttributeError, ValueError):
            raise unexpected_response(self.provider) from None
        ids = [model.id for model in models]
        chosen = next(
            (model_id for model_id in preselected if model_id in ids),
            ids[0] if ids else None,
        )
        return AiModelsRead(models=models, preselected=chosen)

    def check_model(self, model: str) -> None:
        message = [{"role": "user", "content": TEST_PROMPT}]
        if self.provider == AiProvider.openai:
            path = "/responses"
            payload = {
                "model": model,
                "input": TEST_PROMPT,
                "max_output_tokens": TEST_OUTPUT_TOKENS,
                "store": False,
            }
        elif self.provider == AiProvider.anthropic:
            path = "/messages"
            payload = {
                "model": model,
                "max_tokens": TEST_OUTPUT_TOKENS,
                "messages": message,
            }
        elif self.provider == AiProvider.google:
            path = f"/models/{model}:generateContent"
            payload = {
                "contents": [{"parts": [{"text": TEST_PROMPT}]}],
                "generationConfig": {"maxOutputTokens": TEST_OUTPUT_TOKENS},
            }
        else:
            path = "/chat/completions"
            payload = {
                "model": model,
                "max_tokens": TEST_OUTPUT_TOKENS,
                "messages": message,
            }
        body = self._request("POST", path, testing_model=True, json=payload)
        if body.get("status") == "failed":
            raise ProviderError(
                "This model is not available with your key; choose another one"
            )


def provider_problem(provider: AiProvider) -> ProviderError:
    logger.warning("%s failed to generate an answer", PROVIDER_NAMES[provider])
    return ProviderError(
        f"{PROVIDER_NAMES[provider]} is having problems; try again later"
    )


def _list_openai(client: ProviderClient) -> tuple[list[AiModel], list[str]]:
    pages = client._pages(
        {}, lambda body: {"after": body["last_id"]} if body.get("has_more") else None
    )
    found = [item for page in pages for item in page["data"]]
    found.sort(key=lambda item: item.get("created") or 0, reverse=True)
    ids = [
        item["id"]
        for item in found
        if not any(kind in item["id"].lower() for kind in OPENAI_NON_TEXT_KINDS)
    ]
    minis = [
        model_id
        for model_id in ids
        if re.search(r"-mini(-\d{4}-\d{2}-\d{2})?$", model_id)
    ]
    return [AiModel(id=model_id, name=model_id) for model_id in ids], minis


def _list_anthropic(client: ProviderClient) -> tuple[list[AiModel], list[str]]:
    pages = client._pages(
        {"limit": 1000},
        lambda body: {"after_id": body["last_id"]} if body.get("has_more") else None,
    )
    models = [
        AiModel(id=item["id"], name=item.get("display_name") or item["id"])
        for page in pages
        for item in page["data"]
    ]
    return models, [model.id for model in models if "sonnet" in model.id]


def _google_rank(model_id: str) -> tuple[float, bool]:
    version = re.search(r"-(\d+(?:\.\d+)?)", model_id)
    return float(
        version.group(1)
    ) if version else 0.0, "preview" not in model_id and "exp" not in model_id


def _list_google(client: ProviderClient) -> tuple[list[AiModel], list[str]]:
    pages = client._pages(
        {"pageSize": 1000},
        lambda body: (
            {"pageToken": body["nextPageToken"]} if body.get("nextPageToken") else None
        ),
    )
    models = []
    for page in pages:
        for item in page.get("models", []):
            if "generateContent" in item.get("supportedGenerationMethods", []):
                model_id = item["name"].removeprefix("models/")
                models.append(
                    AiModel(id=model_id, name=item.get("displayName") or model_id)
                )
    flashes = [
        model.id
        for model in models
        if re.search(r"-flash(-(preview|latest|exp|\d+))*$", model.id)
    ]
    return models, sorted(flashes, key=_google_rank, reverse=True)


def _list_deepseek(client: ProviderClient) -> tuple[list[AiModel], list[str]]:
    body = client._request("GET", "/models")
    models = [
        AiModel(id=item["id"], name=item.get("name") or item["id"])
        for item in body["data"]
    ]
    preferred = [
        model.id
        for family in ("flash", "chat")
        for model in models
        if family in model.id.split("-")
    ]
    return models, preferred


_LISTERS = {
    AiProvider.openai: _list_openai,
    AiProvider.anthropic: _list_anthropic,
    AiProvider.google: _list_google,
    AiProvider.deepseek: _list_deepseek,
}
