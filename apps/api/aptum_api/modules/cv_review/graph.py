import operator
from collections.abc import Callable, Hashable
from dataclasses import dataclass, field
from datetime import date
from functools import cached_property, partial
from time import monotonic
from typing import Annotated, Any, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import Send
from pydantic import BaseModel

from aptum_api.ai.generation import StructuredModel
from aptum_api.common.enums import TextLanguage
from aptum_api.common.utils import normalize_text
from aptum_api.core.exceptions import AptumError
from aptum_api.modules.cv_review.checks import (
    SUMMARIES,
    CheckedAnalysis,
    CVEvidence,
    Requirement,
    can_be_a_priority,
    checked_analysis,
    cleaned_requirements,
    final_priorities,
    fit_from_requirements,
    in_order,
    numbered,
    with_found_requirements,
)
from aptum_api.modules.cv_review.content import CVContent
from aptum_api.modules.cv_review.generation import (
    Conclusion,
    RoleRequirements,
    SectionAnalysis,
)
from aptum_api.modules.cv_review.privacy import PersonalData
from aptum_api.modules.cv_review.prompts import (
    conclusion_prompts,
    requirements_prompts,
    section_prompts,
)
from aptum_api.modules.cv_review.review import review_content
from aptum_api.modules.cv_review.schemas import (
    MAX_PRIORITIES,
    AnalysisSection,
    RequirementStatus,
    ReviewFinding,
    ReviewRead,
)
from aptum_api.modules.cv_review.sections import (
    PARTS,
    entry_name,
    has_entries_left_out,
    rest_of_cv,
    section_data,
    sections_with_content,
)
from aptum_api.modules.cv_review.store import RequirementsMemory

MAX_CONCURRENT_CALLS = 2
REQUEST_SECONDS = 240.0
SECONDS_FOR_THE_CONCLUSION = 30.0
MIN_SECONDS_FOR_A_CALL = 5.0
MAX_RULE_FINDINGS_SENT = 30

NO_TIME = "The AI model took too long; try again, or choose a faster model in AI Assistant"
UNKNOWN_ROLE = "The AI could not tell what your target role usually asks for; write it as a job title, such as Sales assistant"
FAILED_SECTIONS_NOTICE = "Some parts of your CV could not be reviewed, so some requirements may be in it even if they look missing"
NO_CONCLUSION_NOTICE = "The last step of the AI could not be done, so the summary and the order of the priorities were set by simple rules"
NO_FIT_NOTICE = "There is no fit, because the parts that were not reviewed could change it"
LONG_CV_NOTICE = "Your CV is long, so the AI reviewed only the first entries of each section"

type WritePrompts = Callable[[TextLanguage, dict[str, Any]], tuple[str, str]]


class SectionResult(TypedDict):
    section: str
    analysis: dict[str, Any] | None
    failure: str | None


class AnalysisState(TypedDict, total=False):
    review: dict[str, Any]
    requirements: list[Requirement]
    sections: Annotated[list[SectionResult], operator.add]
    checked: CheckedAnalysis
    conclusion: dict[str, Any]


class SectionTask(TypedDict):
    section: str
    requirements: list[Requirement]
    already_found: list[dict[str, Any]]


@dataclass(frozen=True)
class AnalysisContext:
    model: StructuredModel = field(repr=False)
    content: CVContent = field(repr=False)
    language: TextLanguage
    today: date
    check_active: Callable[[], None] = lambda: None
    memory: RequirementsMemory = field(default_factory=RequirementsMemory, repr=False)
    owner: tuple[Hashable, ...] = ()
    seconds: float = REQUEST_SECONDS
    clock: Callable[[], float] = monotonic
    deadline: float = field(init=False)

    def __post_init__(self) -> None:
        object.__setattr__(self, "deadline", self.clock() + self.seconds)

    @cached_property
    def personal_data(self) -> PersonalData:
        return PersonalData(self.content)

    def generate[T: BaseModel](
        self, write_prompts: WritePrompts, data: dict[str, Any], schema: type[T], *, reserved: float = 0.0
    ) -> T:
        self.check_active()
        seconds = self.deadline - self.clock() - reserved
        if seconds < MIN_SECONDS_FOR_A_CALL:
            raise AptumError(NO_TIME)
        system, prompt = write_prompts(self.language, self.personal_data.hide_all(data))
        return self.model.generate(system=system, prompt=prompt, schema=schema, max_seconds=seconds)


Context = Runtime[AnalysisContext]


def _rules(_: AnalysisState, runtime: Context) -> AnalysisState:
    review = review_content(runtime.context.content, runtime.context.today)
    return {"review": review.model_dump(mode="json")}


def _requirements(_: AnalysisState, runtime: Context) -> AnalysisState:
    context = runtime.context
    context.check_active()
    target_role = context.content.target_role or ""
    key = (*context.owner, normalize_text(context.personal_data.hide(target_role)), context.language)
    remembered = context.memory.get(key)
    if remembered:
        return {"requirements": numbered(remembered)}
    data = {"target_role": target_role}
    answer = context.generate(requirements_prompts, data, RoleRequirements, reserved=SECONDS_FOR_THE_CONCLUSION)
    requirements = cleaned_requirements(answer.requirements, CVEvidence(context.content, context.language))
    if not requirements:
        raise AptumError(UNKNOWN_ROLE)
    context.memory.put(key, requirements)
    return {"requirements": numbered(requirements)}


def _rule_findings(state: AnalysisState) -> list[ReviewFinding]:
    return ReviewRead.model_validate(state["review"]).findings


def _each_section(state: AnalysisState, runtime: Context) -> list[Send]:
    findings = _rule_findings(state)
    return [
        Send(
            "section",
            SectionTask(
                section=section.value,
                requirements=state["requirements"],
                already_found=[
                    {"entry": entry_name(finding.section, finding.entry_id), "problem": finding.title}
                    for finding in findings
                    if PARTS[finding.section] == section
                ][:MAX_RULE_FINDINGS_SENT],
            ),
        )
        for section in sections_with_content(runtime.context.content, runtime.context.today)
    ]


def _section(task: SectionTask, runtime: Context) -> AnalysisState:
    context, section = runtime.context, AnalysisSection(task["section"])
    data = {
        "target_role": context.content.target_role or "",
        "requirements": task["requirements"],
        "already_found": task["already_found"],
        "rest_of_cv": rest_of_cv(context.content, section, context.today),
        **section_data(context.content, section, context.today),
    }
    try:
        write_prompts = partial(section_prompts, section)
        analysis = context.generate(write_prompts, data, SectionAnalysis, reserved=SECONDS_FOR_THE_CONCLUSION)
    except AptumError as exc:
        return {"sections": [SectionResult(section=section.value, analysis=None, failure=exc.detail)]}
    return {"sections": [SectionResult(section=section.value, analysis=analysis.model_dump(mode="json"), failure=None)]}


def failed_sections(state: AnalysisState) -> list[AnalysisSection]:
    failed = {result["section"] for result in state["sections"] if result["failure"]}
    return [section for section in AnalysisSection if section in failed]


def _check(state: AnalysisState, runtime: Context) -> AnalysisState:
    results = {result["section"]: result for result in state["sections"]}
    analyses = {
        section: SectionAnalysis.model_validate(results[section]["analysis"])
        for section in AnalysisSection
        if section in results and results[section]["analysis"] is not None
    }
    if not analyses:
        raise AptumError(state["sections"][0]["failure"] or NO_TIME)
    checked = checked_analysis(
        analyses,
        state["requirements"],
        _rule_findings(state),
        CVEvidence(runtime.context.content, runtime.context.language),
        is_complete=not failed_sections(state),
    )
    return {"checked": checked}


def _finding_data(name: str, finding: ReviewFinding) -> dict[str, Any]:
    data = finding.model_dump(mode="json", include={"severity", "section", "title", "detail"})
    return {"id": name, **data, "lowers_score": finding.affects_score}


def _prioritize(state: AnalysisState, runtime: Context) -> AnalysisState:
    context, checked = runtime.context, state["checked"]
    failed = failed_sections(state)
    rule_findings = _rule_findings(state)
    ai_findings = [ReviewFinding.model_validate(item) for item in checked["findings"]]
    sent = [*in_order(list(filter(can_be_a_priority, rule_findings)))[:MAX_RULE_FINDINGS_SENT], *ai_findings]
    names = {f"f{number}": finding for number, finding in enumerate(sent, 1)}
    notices = [LONG_CV_NOTICE] if has_entries_left_out(context.content) else []
    if failed:
        notices.append(FAILED_SECTIONS_NOTICE)
    evidence = CVEvidence(context.content, context.language)
    missing = [
        requirement
        for requirement, item in zip(state["requirements"], checked["requirements"], strict=True)
        if item["status"] == RequirementStatus.missing
    ]
    data = {
        "target_role": context.content.target_role or "",
        "requirements_in_the_cv": [
            item["text"] for item in checked["requirements"] if item["status"] != RequirementStatus.missing
        ],
        "requirements_to_find": missing,
        "cv": evidence.compact_text() if missing else [],
        "strengths": [item["text"] for item in checked["strengths"]],
        "findings": [_finding_data(name, finding) for name, finding in names.items()],
        "parts_not_reviewed": [section.value for section in failed],
    }
    try:
        answer = context.generate(partial(conclusion_prompts, MAX_PRIORITIES), data, Conclusion)
    except AptumError:
        summary, chosen = None, []
        notices.append(NO_CONCLUSION_NOTICE)
    else:
        checked = with_found_requirements(checked, answer.found, evidence, is_complete=not failed)
        ai_findings = [ReviewFinding.model_validate(item) for item in checked["findings"]]
        summary = evidence.summary(answer.summary, checked["requirements"])
        chosen = [names[name].id for name in answer.priorities if name in names]
    fit = fit_from_requirements(checked["requirements"], is_complete=not failed)
    if fit is None:
        notices.append(NO_FIT_NOTICE)
    return {
        "checked": checked,
        "conclusion": {
            "fit": fit.value if fit else None,
            "summary": summary or SUMMARIES[context.language][fit],
            "priorities": final_priorities(chosen, [*rule_findings, *ai_findings]),
            "notices": notices,
        },
    }


def initial_state() -> AnalysisState:
    return {"sections": []}


def analysis_graph() -> StateGraph:
    graph = StateGraph(AnalysisState, context_schema=AnalysisContext)
    graph.add_node("rules", _rules)
    graph.add_node("requirements", _requirements)
    graph.add_node("section", _section)
    graph.add_node("check", _check)
    graph.add_node("prioritize", _prioritize)
    graph.add_edge(START, "rules")
    graph.add_edge("rules", "requirements")
    graph.add_conditional_edges("requirements", _each_section, ["section"])
    graph.add_edge("section", "check")
    graph.add_edge("check", "prioritize")
    graph.add_edge("prioritize", END)
    return graph
