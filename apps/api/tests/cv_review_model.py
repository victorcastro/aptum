from threading import Lock
from time import sleep
from typing import Any

from aptum_api.modules.cv_review.generation import (
    Conclusion,
    RoleRequirements,
    SectionAnalysis,
)
from aptum_api.modules.cv_review.prompts import SECTION_NAMES

NOTHING = SectionAnalysis(matches=[], strengths=[], problems=[], misspellings=[])
REQUIREMENTS = RoleRequirements(requirements=["Atención al cliente", "Manejo de caja", "Manejo de Excel", "Liderazgo de equipos"])
CONCLUSION = Conclusion(found=[], summary="Tu CV va por buen camino. Cuenta mejor tu trabajo.", priorities=[])


class ReviewModel:
    def __init__(self, requirements=REQUIREMENTS, conclusion=CONCLUSION, default=NOTHING, seconds=0.0, **sections):
        self.answers = {"requirements": requirements, "conclusion": conclusion, **sections}
        self.default = default
        self.seconds = seconds
        self.calls: list[str] = []
        self.prompts: dict[str, tuple[str, str]] = {}
        self.limits: dict[str, float | None] = {}
        self.running = 0
        self.most_running = 0
        self.on_call = lambda name: None
        self._lock = Lock()

    def _name(self, system: str, schema: type) -> str:
        if schema is RoleRequirements:
            return "requirements"
        if schema is Conclusion:
            return "conclusion"
        return next(section.value for section, text in SECTION_NAMES.items() if f"one part of a CV: {text}." in system)

    def generate(self, *, system: str, prompt: str, schema: type, max_seconds: float | None = None) -> Any:
        name = self._name(system, schema)
        with self._lock:
            self.calls.append(name)
            self.prompts[name] = system, prompt
            self.limits[name] = max_seconds
            self.running += 1
            self.most_running = max(self.most_running, self.running)
        try:
            sleep(self.seconds)
            self.on_call(name)
            answer = self.answers.get(name, self.default)
            if isinstance(answer, Exception):
                raise answer
            assert isinstance(answer, schema)
            return answer
        finally:
            with self._lock:
                self.running -= 1
