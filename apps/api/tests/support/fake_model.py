from typing import Any

from pydantic import BaseModel

from aptum_api.ai.generation import InvalidGenerationError


class FakeModel:
    def __init__(self, *results: BaseModel | Exception) -> None:
        self.results = list(results)
        self.systems: list[str] = []
        self.prompts: list[str] = []
        self.schemas: list[type] = []
        self.limits: list[float | None] = []
        self.on_call = lambda: None

    def generate(self, *, system: str, prompt: str, schema: type, max_seconds: float | None = None) -> Any:
        self.systems.append(system)
        self.prompts.append(prompt)
        self.schemas.append(schema)
        self.limits.append(max_seconds)
        self.on_call()
        result = self.results.pop(0)
        if isinstance(result, Exception):
            raise result
        assert isinstance(result, schema)
        return result


def invalid() -> InvalidGenerationError:
    return InvalidGenerationError("The AI model sent an answer that is not valid")
