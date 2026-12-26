from typing import Annotated

from pydantic import BaseModel, SecretStr, StringConstraints

from aptum_api.common.enums import AiProvider

MODEL_ID_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9._:\-]{0,127}$"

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


class AiModelsRequest(BaseModel):
    provider: AiProvider
    api_key: ApiKey | None = None


class AiModel(BaseModel):
    id: str
    name: str


class AiModelsRead(BaseModel):
    models: list[AiModel]
    preselected: str | None


class AiSettingsRead(BaseModel):
    provider: AiProvider | None
    model: str | None
    api_key_hint: str | None


class AiCredentials(BaseModel):
    provider: AiProvider
    model: str
    api_key: SecretStr
