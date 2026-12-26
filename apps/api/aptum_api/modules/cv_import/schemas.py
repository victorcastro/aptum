from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

MAX_ITEMS = 500

ImportSection = Literal[
    "header", "experience", "education", "skills", "languages", "certifications", "projects"
]
ItemId = Annotated[str, Field(max_length=64)]


class ImportItem(BaseModel):
    id: ItemId
    section: ImportSection
    title: str
    detail: str | None
    replaces: str | None = Field(description="The value the CV has now, when the item would change it.")


class ImportOption(BaseModel):
    value: str
    label: str


class ImportQuestion(BaseModel):
    id: ItemId
    item_id: ItemId = Field(description="The item cannot be saved until all its questions are answered.")
    kind: Literal["choice", "month", "text"] = Field(description="The answer to `month` is YYYY-MM.")
    text: str
    reason: str
    options: list[ImportOption] = Field(
        description="The answer to `choice` is one of these values. For `month`, they are alternatives to a month."
    )


class CVImportRead(BaseModel):
    id: UUID
    expires_at: datetime
    items: list[ImportItem]
    questions: list[ImportQuestion]
    notices: list[str] = Field(description="What was left out of the draft and why.")


class CVImportConfirm(BaseModel):
    item_ids: Annotated[list[ItemId], Field(min_length=1, max_length=MAX_ITEMS)]
    answers: Annotated[
        dict[ItemId, Annotated[str, Field(max_length=200)]],
        Field(max_length=MAX_ITEMS, description="By question id."),
    ]
