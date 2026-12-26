from pydantic import BaseModel

MODEL_ID_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9._:\-]{0,127}$"


class AiModel(BaseModel):
    id: str
    name: str


class AiModelsRead(BaseModel):
    models: list[AiModel]
    preselected: str | None
