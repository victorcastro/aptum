import json
import logging
from dataclasses import dataclass, field

from pydantic import BaseModel, ValidationError

from aptum_api.ai.generation import InvalidGenerationError
from aptum_api.ai.json_schema import (
    blank_texts_to_null,
    count_unions,
    portable_schema,
    without_nullable_texts,
)
from aptum_api.ai.providers import (
    PROVIDER_NAMES,
    ProviderClient,
    provider_problem,
    unexpected_response,
)
from aptum_api.common.enums import AiProvider

logger = logging.getLogger(__name__)

SCHEMA_NAME = "result"
MAX_OUTPUT_TOKENS = 32_000
ANTHROPIC_MAX_UNIONS = 16
BLANK_TEXT_RULE = (
    "When a text value is missing, write an empty string, never the word null."
)
TRUNCATED = "The AI answer was cut off because it is too long; try with less text"
REFUSED = "The AI model refused to process this text; try another model"
EMPTY = "The AI model sent an empty answer; try again"
INVALID = (
    "The AI model sent an answer that is not valid; try again or use another model"
)

ANTHROPIC_FAILURES = {
    "max_tokens": TRUNCATED,
    "model_context_window_exceeded": TRUNCATED,
    "refusal": REFUSED,
}
GOOGLE_FAILURES = {
    "MAX_TOKENS": TRUNCATED,
    "CONTINUATION": TRUNCATED,
    **dict.fromkeys(
        ("SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII"), REFUSED
    ),
    **dict.fromkeys(("LANGUAGE", "ESCALATION", "PUP_LIMITED_DISABLED"), REFUSED),
}


def _responses_text(provider: AiProvider, body: dict) -> str:
    status = body["status"]
    if status == "failed":
        raise provider_problem(provider)
    if status == "incomplete":
        reason = (body.get("incomplete_details") or {}).get("reason")
        raise InvalidGenerationError(
            REFUSED if reason == "content_filter" else TRUNCATED
        )
    if status != "completed":
        raise unexpected_response(provider)
    parts = [
        part
        for item in body["output"]
        if item["type"] == "message"
        for part in item["content"]
    ]
    if any(part["type"] == "refusal" for part in parts):
        raise InvalidGenerationError(REFUSED)
    return "".join(part["text"] for part in parts if part["type"] == "output_text")


def _anthropic_text(body: dict) -> str:
    reason = body["stop_reason"]
    if reason != "end_turn":
        raise InvalidGenerationError(ANTHROPIC_FAILURES.get(reason, INVALID))
    return "".join(
        block["text"] for block in body["content"] if block["type"] == "text"
    )


def _google_text(body: dict) -> str:
    if not body.get("candidates"):
        blocked = (body.get("promptFeedback") or {}).get("blockReason")
        raise InvalidGenerationError(REFUSED if blocked else EMPTY)
    candidate = body["candidates"][0]
    reason = candidate["finishReason"]
    if reason != "STOP":
        raise InvalidGenerationError(GOOGLE_FAILURES.get(reason, INVALID))
    parts = (candidate.get("content") or {}).get("parts") or []
    return "".join(part.get("text", "") for part in parts if not part.get("thought"))


def _load(text: str) -> object:
    try:
        return json.loads(text)
    except (ValueError, RecursionError):
        return None


def _validated[T: BaseModel](schema: type[T], data: object) -> T | None:
    try:
        return schema.model_validate(data)
    except ValidationError:
        return None


@dataclass
class ProviderModel:
    provider: AiProvider
    model: str
    api_key: str = field(repr=False)

    def generate[T: BaseModel](
        self, *, system: str, prompt: str, schema: type[T], max_seconds: float | None = None
    ) -> T:
        original = portable_schema(schema)
        sent = original
        if (
            self.provider == AiProvider.anthropic
            and count_unions(original) > ANTHROPIC_MAX_UNIONS
        ):
            sent = without_nullable_texts(original)
            system = f"{system}\n\n{BLANK_TEXT_RULE}"
        path, payload = self._request(system, prompt, sent)
        body = ProviderClient(self.provider, self.api_key).generate(
            path, payload, max_seconds
        )
        text = self._text(body)
        if not text.strip():
            raise self._invalid(EMPTY)
        data = _load(text)
        if sent is not original:
            data = blank_texts_to_null(data, original, original.get("$defs", {}))
        result = _validated(schema, data)
        if result is None:
            raise self._invalid(INVALID)
        return result

    def _invalid(self, message: str) -> InvalidGenerationError:
        logger.warning("%s sent an unusable answer", PROVIDER_NAMES[self.provider])
        return InvalidGenerationError(message)

    def _text(self, body: dict) -> str:
        try:
            if self.provider == AiProvider.anthropic:
                return _anthropic_text(body)
            if self.provider == AiProvider.google:
                return _google_text(body)
            return _responses_text(self.provider, body)
        except (KeyError, TypeError, AttributeError, IndexError):
            pass
        raise unexpected_response(self.provider)

    def _request(self, system: str, prompt: str, schema: dict) -> tuple[str, dict]:
        json_format = {"type": "json_schema", "schema": schema}
        if self.provider == AiProvider.anthropic:
            return "/messages", {
                "model": self.model,
                "max_tokens": MAX_OUTPUT_TOKENS,
                "system": system,
                "messages": [{"role": "user", "content": prompt}],
                "output_config": {"format": json_format},
            }
        if self.provider == AiProvider.google:
            return f"/models/{self.model}:generateContent", {
                "systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseFormat": {
                        "text": {"mimeType": "APPLICATION_JSON", "schema": schema}
                    }
                },
            }
        payload = {
            "model": self.model,
            "instructions": system,
            "input": prompt,
            "text": {"format": {**json_format, "name": SCHEMA_NAME}},
        }
        if self.provider == AiProvider.openai:
            payload["text"]["format"]["strict"] = True
            payload["store"] = False
        else:
            payload["max_output_tokens"] = MAX_OUTPUT_TOKENS
            payload["reasoning"] = {"effort": "low"}
        return "/responses", payload
