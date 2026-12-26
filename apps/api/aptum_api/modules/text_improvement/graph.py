from collections.abc import Callable
from dataclasses import dataclass, field
from time import monotonic
from typing import Any, Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import Command, interrupt
from pydantic import BaseModel

from aptum_api.ai.generation import InvalidGenerationError, StructuredModel
from aptum_api.common.utils import clean_line
from aptum_api.core.exceptions import AptumError
from aptum_api.modules.text_improvement.checks import (
    Draft,
    Question,
    Request,
    check_draft,
    cleaned_draft,
    invented_figures,
    is_a_list,
    known_figures,
    quoted_in,
    result_of,
)
from aptum_api.modules.text_improvement.generation import (
    Analysis,
    Evaluation,
    WrittenItems,
    WrittenText,
)
from aptum_api.modules.text_improvement.prompts import (
    analysis_prompts,
    evaluation_prompts,
    writing_prompts,
)
from aptum_api.modules.text_improvement.schemas import MAX_QUESTIONS

MAX_DRAFTS = 2
REQUEST_SECONDS = 240.0
SECONDS_FOR_ANOTHER_DRAFT = 60.0
SECONDS_FOR_AN_EVALUATION = 20.0
MAX_QUESTION_LENGTH = 300
MAX_PROBLEM_LENGTH = 300
MAX_QUOTED_CLAIMS = 5

NOT_REVIEWED_NOTICE = "The last review of the text could not be done; read it carefully before using it"
UNSUPPORTED_NOTICE = "Some parts of the text may say more than you described; check them"
CLARITY_NOTICE = "The text may still be unclear in some parts; read it before using it"


class Accepted(TypedDict):
    draft: Draft
    notices: list[str]
    unsupported_claims: int


class ImprovementState(TypedDict, total=False):
    request: Request
    questions: list[Question]
    answers: dict[str, str | None]
    drafts: int
    draft: Draft | None
    problems: list[str]
    accepted: Accepted | None
    proposal: dict[str, Any] | None
    failure: str | None


@dataclass(frozen=True)
class ImprovementContext:
    model: StructuredModel = field(repr=False)
    check_active: Callable[[], None] = lambda: None
    seconds: float = REQUEST_SECONDS
    clock: Callable[[], float] = monotonic
    deadline: float = field(init=False)

    def __post_init__(self) -> None:
        object.__setattr__(self, "deadline", self.clock() + self.seconds)

    def remaining(self) -> float:
        return self.deadline - self.clock()

    def generate[T: BaseModel](self, prompts: tuple[str, str], schema: type[T]) -> T:
        self.check_active()
        system, prompt = prompts
        return self.model.generate(system=system, prompt=prompt, schema=schema, max_seconds=max(self.remaining(), 1.0))


Context = Runtime[ImprovementContext]
_FRESH_START: ImprovementState = {
    "drafts": 0,
    "draft": None,
    "problems": [],
    "accepted": None,
    "proposal": None,
    "failure": None,
}


def initial_state(request: Request) -> ImprovementState:
    return {**_FRESH_START, "request": request, "questions": [], "answers": {}}


def _analyze(state: ImprovementState, runtime: Context) -> ImprovementState:
    request = state["request"]
    analysis = runtime.context.generate(analysis_prompts(request), Analysis)
    known = known_figures(request, [], {})
    questions = []
    for missing in analysis.missing_figures:
        text = clean_line(missing.question, MAX_QUESTION_LENGTH)
        reason = clean_line(missing.reason, MAX_QUESTION_LENGTH) or ""
        if text and not invented_figures([text, reason], request, known):
            questions.append(Question(id=f"question-{len(questions) + 1}", text=text, reason=reason))
    return {"questions": questions[:MAX_QUESTIONS]}


def _after_analyze(state: ImprovementState) -> str:
    return "ask" if state["questions"] else "write"


def _ask(state: ImprovementState) -> ImprovementState:
    answers = interrupt([question["id"] for question in state["questions"]])
    return {**_FRESH_START, "answers": answers}


def _can_write_again(drafts: int, context: ImprovementContext) -> bool:
    return drafts < MAX_DRAFTS and context.remaining() >= SECONDS_FOR_ANOTHER_DRAFT


def _deliver(accepted: Accepted, update: ImprovementState) -> Command:
    proposal = result_of(accepted["draft"], accepted["notices"])
    return Command(goto=END, update={**update, "proposal": proposal})


def _fail(state: ImprovementState, failure: str) -> Command:
    return Command(goto="ask" if state["questions"] else END, update={"failure": failure})


def _write(state: ImprovementState, runtime: Context) -> Command[Literal["evaluate", "write", "ask", "__end__"]]:
    request = state["request"]
    drafts = state["drafts"] + 1
    schema = WrittenItems if is_a_list(request) else WrittenText
    prompts = writing_prompts(request, state["questions"], state["answers"], state["draft"], state["problems"])
    try:
        written = runtime.context.generate(prompts, schema)
    except AptumError as exc:
        if state["accepted"]:
            return _deliver(state["accepted"], {"drafts": drafts})
        if isinstance(exc, InvalidGenerationError) and _can_write_again(drafts, runtime.context):
            problems = ["The answer did not follow the requested structure"]
            return Command(goto="write", update={"drafts": drafts, "problems": problems})
        return _fail(state, exc.detail)
    return Command(goto="evaluate", update={"drafts": drafts, "draft": cleaned_draft(written)})


def _reviewed(state: ImprovementState, context: ImprovementContext) -> tuple[Accepted, list[str]]:
    draft = state["draft"]
    not_reviewed = Accepted(draft=draft, notices=[NOT_REVIEWED_NOTICE], unsupported_claims=0)
    if context.remaining() < SECONDS_FOR_AN_EVALUATION:
        return not_reviewed, []
    prompts = evaluation_prompts(state["request"], state["questions"], state["answers"], draft)
    try:
        evaluation = context.generate(prompts, Evaluation)
    except AptumError:
        return not_reviewed, []
    claims = [claim for text in evaluation.unsupported_claims if (claim := clean_line(text, MAX_PROBLEM_LENGTH))]
    unclear = [problem for text in evaluation.clarity_problems if (problem := clean_line(text, MAX_PROBLEM_LENGTH))]
    quotes = [quote for claim in claims[:MAX_QUOTED_CLAIMS] if (quote := quoted_in(draft, claim))]
    notices = [f'Check this part, your description may not support it: "{quote}"' for quote in quotes]
    if len(quotes) < len(claims):
        notices.append(UNSUPPORTED_NOTICE)
    if unclear:
        notices.append(CLARITY_NOTICE)
    problems = [f"The person never said this, remove it: {claim}" for claim in claims] + unclear
    return Accepted(draft=draft, notices=notices, unsupported_claims=len(claims)), problems


def _evaluate(state: ImprovementState, runtime: Context) -> Command[Literal["write", "ask", "__end__"]]:
    known = known_figures(state["request"], state["questions"], state["answers"])
    check = check_draft(state["draft"], state["request"], known)
    accepted, problems = state["accepted"], check.problems
    if check.failure is None:
        candidate = Accepted(draft=state["draft"], notices=check.notices, unsupported_claims=0)
        if not problems:
            candidate, problems = _reviewed(state, runtime.context)
        if accepted is None or candidate["unsupported_claims"] <= accepted["unsupported_claims"]:
            accepted = candidate
    if problems and _can_write_again(state["drafts"], runtime.context):
        return Command(goto="write", update={"problems": problems, "accepted": accepted})
    if accepted:
        return _deliver(accepted, {"accepted": accepted})
    return _fail(state, check.failure)


def improvement_graph() -> StateGraph:
    graph = StateGraph(ImprovementState, context_schema=ImprovementContext)
    graph.add_node("analyze", _analyze)
    graph.add_node("ask", _ask)
    graph.add_node("write", _write)
    graph.add_node("evaluate", _evaluate)
    graph.add_edge(START, "analyze")
    graph.add_conditional_edges("analyze", _after_analyze, ["ask", "write"])
    graph.add_edge("ask", "write")
    return graph
