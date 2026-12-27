from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict


class _Generated(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RoleRequirements(_Generated):
    requirements: list[str]


class RequirementMatch(_Generated):
    requirement: str
    status: Literal["shown", "partial"]
    quote: str


class QuotedStrength(_Generated):
    text: str
    quote: str


class ProblemKind(StrEnum):
    vague = "vague"
    unclear = "unclear"
    off_target = "off_target"


class QuotedField(StrEnum):
    headline = "headline"
    summary = "summary"
    position = "position"
    description = "description"
    bullets = "bullets"
    name = "name"
    field_of_study = "field_of_study"


class QuotedProblem(_Generated):
    kind: ProblemKind
    severity: Literal["warning", "suggestion"]
    entry: str | None
    field: QuotedField | None
    quote: str
    title: str
    detail: str


class Misspelling(_Generated):
    entry: str | None
    written: str
    correct: str


class SectionAnalysis(_Generated):
    matches: list[RequirementMatch]
    strengths: list[QuotedStrength]
    problems: list[QuotedProblem]
    misspellings: list[Misspelling]


class FoundRequirement(_Generated):
    requirement: str
    quote: str


class Conclusion(_Generated):
    found: list[FoundRequirement]
    summary: str
    priorities: list[str]
