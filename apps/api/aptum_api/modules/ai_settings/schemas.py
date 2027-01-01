from typing import Annotated

from pydantic import BaseModel, Field, SecretStr, StringConstraints

from aptum_api.ai.schemas import MODEL_ID_PATTERN
from aptum_api.common.enums import AiProvider

ApiKey = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=16, max_length=512, pattern=r"^[!-~]+$"
    ),
]
ModelId = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=MODEL_ID_PATTERN)
]


class AiSettingsUpdate(BaseModel):
    provider: AiProvider
    model: ModelId
    api_key: ApiKey | None = None


class AiSwitchUpdate(BaseModel):
    is_enabled: bool


class AiModelsRequest(BaseModel):
    provider: AiProvider
    api_key: ApiKey | None = None


class AiSettingsRead(BaseModel):
    provider: AiProvider | None
    model: str | None
    api_key_hint: str | None
    is_enabled: bool = Field(description="False when the user turned AI off, or has no key.")


class AiCredentials(BaseModel):
    provider: AiProvider
    model: str
    api_key: SecretStr
