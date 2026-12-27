from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict

from aptum_api.modules.cv_review.schemas import Fit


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


class QuotedProblem(_Generated):
    kind: ProblemKind
    severity: Literal["warning", "suggestion"]
    entry: str | None
    quote: str
    title: str
    detail: str


class SectionAnalysis(_Generated):
    matches: list[RequirementMatch]
    strengths: list[QuotedStrength]
    problems: list[QuotedProblem]


class Conclusion(_Generated):
    fit: Fit
    summary: str
    priorities: list[str]
