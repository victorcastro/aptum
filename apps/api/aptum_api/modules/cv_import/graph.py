from dataclasses import dataclass, field
from typing import Any, TypedDict

from langgraph.graph import START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import interrupt

from aptum_api.ai.generation import InvalidGenerationError, StructuredModel
from aptum_api.core.exceptions import AptumError
from aptum_api.modules.cv_import.cleaning import Catalogs, clean_extraction
from aptum_api.modules.cv_import.draft import (
    CurrentName,
    Entry,
    build_content,
    prepare_entries,
)
from aptum_api.modules.cv_import.extraction import ExtractedCV
from aptum_api.modules.cv_import.prompts import extraction_prompt, system_prompt

MAX_ATTEMPTS = 2
PROBLEMS_WORTH_A_RETRY = 3


class ImportState(TypedDict, total=False):
    source: str
    current_name: CurrentName
    catalogs: dict[str, Any]
    attempts: int
    needs_validation: bool
    answer: dict[str, Any]
    extracted: dict[str, Any]
    problems: list[str]
    notices: list[str]
    entries: list[Entry]
    selection: dict[str, Any]
    content: dict[str, Any]


@dataclass(frozen=True)
class ImportContext:
    model: StructuredModel = field(repr=False)


def _extract(state: ImportState, runtime: Runtime[ImportContext]) -> ImportState:
    attempts = state.get("attempts", 0) + 1
    try:
        cv = runtime.context.model.generate(
            system=system_prompt(Catalogs(**state["catalogs"])),
            prompt=extraction_prompt(state["source"], state.get("problems", [])),
            schema=ExtractedCV,
        )
    except AptumError as exc:
        if state.get("extracted"):
            return {"attempts": attempts, "needs_validation": False}
        if attempts == MAX_ATTEMPTS or not isinstance(exc, InvalidGenerationError):
            raise
        problems = ["The answer did not follow the requested structure"]
        return {"attempts": attempts, "needs_validation": False, "problems": problems}
    return {"attempts": attempts, "needs_validation": True, "answer": cv.model_dump()}


def _after_extract(state: ImportState) -> str:
    if state["needs_validation"]:
        return "validate"
    return "prepare" if state.get("extracted") else "extract"


def _validate(state: ImportState) -> ImportState:
    answer = ExtractedCV.model_validate(state["answer"])
    result = clean_extraction(answer, state["source"], Catalogs(**state["catalogs"]))
    if state.get("extracted") and len(result.problems) >= len(state["problems"]):
        return {}
    return {"extracted": result.cv.model_dump(), "problems": result.problems, "notices": result.notices}


def _after_validate(state: ImportState) -> str:
    worth_a_retry = len(state["problems"]) >= PROBLEMS_WORTH_A_RETRY
    return "extract" if worth_a_retry and state["attempts"] < MAX_ATTEMPTS else "prepare"


def _prepare(state: ImportState) -> ImportState:
    cv = ExtractedCV.model_validate(state["extracted"])
    return {"entries": prepare_entries(cv, state["current_name"], Catalogs(**state["catalogs"]))}


def _review(state: ImportState) -> ImportState:
    return {"selection": interrupt([entry["item"]["id"] for entry in state["entries"]])}


def _build(state: ImportState) -> ImportState:
    selection = state["selection"]
    return {"content": build_content(state["entries"], selection["item_ids"], selection["answers"])}


def import_graph() -> StateGraph:
    graph = StateGraph(ImportState, context_schema=ImportContext)
    graph.add_node("extract", _extract)
    graph.add_node("validate", _validate)
    graph.add_node("prepare", _prepare)
    graph.add_node("review", _review)
    graph.add_node("build", _build)
    graph.add_edge(START, "extract")
    graph.add_conditional_edges("extract", _after_extract, ["validate", "extract", "prepare"])
    graph.add_conditional_edges("validate", _after_validate, ["extract", "prepare"])
    graph.add_edge("prepare", "review")
    graph.add_edge("review", "build")
    graph.add_edge("build", "review")
    return graph
