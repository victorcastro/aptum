from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, model_validator

MAX_QUESTIONS = 4
MAX_ITEMS = 15
MAX_ITEM_LENGTH = 300
MAX_TEXT_LENGTH = 6000

QuestionId = Annotated[str, Field(max_length=64)]
ItemText = Annotated[str, Field(max_length=MAX_ITEM_LENGTH)]
ContextText = Annotated[str, Field(max_length=255)]


class TextKind(StrEnum):
    summary = "summary"
    experience_description = "experience_description"
    responsibilities = "responsibilities"
    project_description = "project_description"


class TextLanguage(StrEnum):
    es = "es"
    en = "en"


class TextImprovementStatus(StrEnum):
    questions = "questions"
    proposal = "proposal"


class TextImprovementCreate(BaseModel):
    kind: TextKind
    language: TextLanguage = Field(description="Language of the proposal. The questions use the language of `description`.")
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)] = Field(
        description="What the user did, in their own words."
    )
    current_text: Annotated[str, Field(max_length=MAX_TEXT_LENGTH)] | None = Field(
        default=None, description="The text the form has now."
    )
    current_items: Annotated[list[ItemText], Field(max_length=MAX_ITEMS)] = Field(
        default_factory=list, description="The bullets the form has now. Only for `responsibilities`."
    )
    role: ContextText | None = Field(default=None, description="Position or project name in the form.")
    organization: ContextText | None = Field(default=None, description="Company in the form.")

    @model_validator(mode="after")
    def _check_items(self):
        if self.current_items and self.kind != TextKind.responsibilities:
            raise ValueError("current_items is only for responsibilities")
        return self


class TextImprovementQuestion(BaseModel):
    id: QuestionId
    text: str
    reason: str


class TextImprovementRead(BaseModel):
    id: UUID | None = Field(description="The draft that waits for the answers; null with a proposal.")
    status: TextImprovementStatus
    questions: list[TextImprovementQuestion] = Field(max_length=MAX_QUESTIONS)
    text: str | None = Field(description="The proposal, except for `responsibilities`. Nothing is saved in the CV.")
    items: Annotated[list[ItemText], Field(max_length=MAX_ITEMS)] | None = Field(
        description="The proposed bullets, only for `responsibilities`."
    )
    notices: list[str] = Field(description="What the user should check in the proposal.")


class TextImprovementAnswer(BaseModel):
    question_id: QuestionId
    answer: Annotated[str, Field(max_length=300)] | None = Field(description="Null when the user does not know.")


class TextImprovementAnswers(BaseModel):
    answers: Annotated[list[TextImprovementAnswer], Field(max_length=MAX_QUESTIONS)] = Field(
        description="A question without an answer counts as null."
    )
