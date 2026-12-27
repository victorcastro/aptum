import os
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any
from uuid import uuid4

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import StateGraph
from langgraph.types import Command
from langsmith.run_helpers import tracing_context

LEGACY_TRACING_VARIABLES = ("LANGCHAIN_TRACING", "LANGCHAIN_HANDLER")


@contextmanager
def without_tracing() -> Iterator[None]:
    for name in LEGACY_TRACING_VARIABLES:
        os.environ.pop(name, None)
    with tracing_context(enabled=False, parent=False):
        yield


class PausableRun:
    def __init__(self, builder: StateGraph, *, max_concurrency: int | None = None) -> None:
        self._max_concurrency = max_concurrency
        self._thread_id = uuid4().hex
        self._saver = InMemorySaver()
        self._graph = builder.compile(checkpointer=self._saver)

    def start(self, state: dict[str, Any], context: Any) -> dict[str, Any]:
        return self._invoke(state, context)

    def resume(self, answer: Any, context: Any = None) -> dict[str, Any]:
        return self._invoke(Command(resume=answer), context)

    def erase(self) -> None:
        self._saver.delete_thread(self._thread_id)

    def _invoke(self, value: Any, context: Any) -> dict[str, Any]:
        config: dict[str, Any] = {"configurable": {"thread_id": self._thread_id}}
        if self._max_concurrency is not None:
            config["max_concurrency"] = self._max_concurrency
        with without_tracing():
            return self._graph.invoke(value, config, context=context, version="v2").value
