from typing import Protocol

from pydantic import BaseModel

from aptum_api.core.exceptions import AptumError


class InvalidGenerationError(AptumError):
    pass


class StructuredModel(Protocol):
    def generate[T: BaseModel](
        self, *, system: str, prompt: str, schema: type[T], max_seconds: float | None = None
    ) -> T: ...
