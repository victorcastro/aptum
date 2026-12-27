from pydantic import BaseModel, ConfigDict


class _Generated(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MissingDetail(_Generated):
    question: str
    reason: str


class Analysis(_Generated):
    missing_details: list[MissingDetail]


class WrittenText(_Generated):
    text: str


class WrittenItems(_Generated):
    items: list[str]


class ClarityProblem(_Generated):
    fragment: str
    problem: str


class Evaluation(_Generated):
    unsupported_claims: list[str]
    clarity_problems: list[ClarityProblem]
