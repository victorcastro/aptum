from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from aptum_api.ai.pending import PendingRun
from aptum_api.ai.provider_model import ProviderModel
from aptum_api.ai.runtime import PausableRun
from aptum_api.common.utils import clean_line
from aptum_api.core.exceptions import AptumError, NotFoundError
from aptum_api.modules.ai_settings.service import AiSettingsService
from aptum_api.modules.cvs.repository import CVRepository
from aptum_api.modules.cvs.service import CVService
from aptum_api.modules.text_improvement.checks import Question, Request
from aptum_api.modules.text_improvement.graph import (
    ImprovementContext,
    improvement_graph,
    initial_state,
)
from aptum_api.modules.text_improvement.schemas import (
    TextImprovementAnswers,
    TextImprovementCreate,
    TextImprovementRead,
    TextImprovementStatus,
)
from aptum_api.modules.text_improvement.store import improvements


def _checked_answers(questions: list[Question], data: TextImprovementAnswers) -> dict[str, str | None]:
    ids = [answer.question_id for answer in data.answers]
    known = [question["id"] for question in questions]
    if set(ids) - set(known):
        raise AptumError("Some of the answers are not for a question of this text")
    if len(set(ids)) != len(ids):
        raise AptumError("Answer each question only once")
    return {**dict.fromkeys(known), **{answer.question_id: clean_line(answer.answer) for answer in data.answers}}


def _proposal(result: dict[str, Any]) -> TextImprovementRead:
    return TextImprovementRead(id=None, status=TextImprovementStatus.proposal, questions=[], **result["proposal"])


class TextImprovementService:
    def __init__(self, db: Session, cv_id: UUID | None = None) -> None:
        self.db = db
        self.cv_id = cv_id

    def start(self, user_id: int, data: TextImprovementCreate) -> TextImprovementRead:
        cv = CVService(self.db, self.cv_id).get_or_create(user_id)
        cv_id = cv.id
        request = Request(**data.model_dump(mode="json"), target_role=cv.target_role)
        context = self._context(user_id)
        self.db.commit()
        pending = improvements.open(user_id, cv_id, PausableRun(improvement_graph()))
        try:
            result = pending.run.start(initial_state(request), context)
            if result["failure"]:
                raise AptumError(result["failure"])
            if result["proposal"]:
                improvements.remove(pending)
                return _proposal(result)
            return self._questions(pending, result["questions"])
        except BaseException:
            improvements.remove(pending)
            raise

    def answer(self, user_id: int, improvement_id: UUID, data: TextImprovementAnswers) -> TextImprovementRead:
        cv = CVRepository(self.db).find_selected(user_id, self.cv_id)
        if cv is None:
            raise NotFoundError("CV not found")
        cv_id = cv.id
        pending = improvements.claim(improvement_id, user_id, cv_id)
        try:
            answers = _checked_answers(pending.payload, data)
            context = self._context(user_id)
            self.db.commit()
        except BaseException:
            improvements.release(pending)
            raise
        try:
            result = pending.run.resume(answers, context)
        except BaseException:
            improvements.remove(pending)
            raise
        if result["failure"]:
            improvements.release(pending)
            raise AptumError(result["failure"])
        improvements.remove(pending)
        return _proposal(result)

    def discard(self, user_id: int, improvement_id: UUID) -> None:
        improvements.remove(improvements.claim(improvement_id, user_id))

    def _context(self, user_id: int) -> ImprovementContext:
        credentials = AiSettingsService(self.db).credentials(user_id)
        if credentials is None:
            raise AptumError("Save your AI API key in Settings before improving a text")
        model = ProviderModel(credentials.provider, credentials.model, credentials.api_key.get_secret_value())
        return ImprovementContext(model)

    @staticmethod
    def _questions(pending: PendingRun[list[Question]], questions: list[Question]) -> TextImprovementRead:
        improvements.wait_for_user(pending, questions)
        return TextImprovementRead(
            id=pending.id,
            status=TextImprovementStatus.questions,
            questions=questions,
            text=None,
            items=None,
            notices=[],
        )
