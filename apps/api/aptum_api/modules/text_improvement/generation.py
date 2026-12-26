from pydantic import BaseModel, ConfigDict


class _Generated(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MissingFigure(_Generated):
    question: str
    reason: str


class Analysis(_Generated):
    missing_figures: list[MissingFigure]


class WrittenText(_Generated):
    text: str


class WrittenItems(_Generated):
    items: list[str]


class Evaluation(_Generated):
    unsupported_claims: list[str]
    clarity_problems: list[str]
