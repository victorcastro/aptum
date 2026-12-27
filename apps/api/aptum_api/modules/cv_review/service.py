from datetime import UTC, date, datetime
from uuid import UUID

from sqlalchemy.orm import Session

from aptum_api.ai.pending import RunAbandonedError
from aptum_api.ai.provider_model import ProviderModel
from aptum_api.ai.runtime import PausableRun
from aptum_api.core.exceptions import AptumError, ConflictError
from aptum_api.modules.ai_settings.service import AiSettingsService
from aptum_api.modules.cv_review.content import CVContent, content_of
from aptum_api.modules.cv_review.graph import (
    MAX_CONCURRENT_CALLS,
    AnalysisContext,
    analysis_graph,
    failed_sections,
    initial_state,
)
from aptum_api.modules.cv_review.review import review_content
from aptum_api.modules.cv_review.schemas import (
    ReviewAnalysisCreate,
    ReviewAnalysisRead,
    ReviewRead,
)
from aptum_api.modules.cv_review.sections import sections_with_content
from aptum_api.modules.cv_review.store import analyses
from aptum_api.modules.cvs.service import CVService


def _today() -> date:
    return datetime.now(UTC).date()


def _check_can_be_analysed(content: CVContent) -> None:
    if not sections_with_content(content):
        raise AptumError("Your CV is empty; add your experience, studies or skills before the review with AI")
    if content.target_role is None:
        raise AptumError("Save the role you want before the review with AI")


class CVReviewService:
    def __init__(self, db: Session, cv_id: UUID | None = None) -> None:
        self.db = db
        self.cv_id = cv_id

    def review(self, user_id: int) -> ReviewRead:
        cv = CVService(self.db, self.cv_id).get_or_create(user_id)
        return review_content(content_of(cv), _today())

    def analyse(self, user_id: int, data: ReviewAnalysisCreate) -> ReviewAnalysisRead:
        cv = CVService(self.db, self.cv_id).get_or_create(user_id)
        cv_id, content = cv.id, content_of(cv)
        _check_can_be_analysed(content)
        model = self._model(user_id)
        self.db.commit()
        pending = analyses.open(user_id, cv_id, PausableRun(analysis_graph(), max_concurrency=MAX_CONCURRENT_CALLS))
        context = AnalysisContext(model, content, data.language, _today(), pending.check_not_abandoned)
        try:
            result = pending.run.start(initial_state(), context)
            analyses.finish(pending)
        except RunAbandonedError:
            raise ConflictError(analyses.messages.abandoned) from None
        finally:
            analyses.remove(pending)
        return ReviewAnalysisRead(
            **result["checked"],
            **result["conclusion"],
            review=result["review"],
            failed_sections=failed_sections(result),
        )

    @staticmethod
    def cancel(user_id: int) -> None:
        analyses.cancel_current(user_id)

    def _model(self, user_id: int) -> ProviderModel:
        credentials = AiSettingsService(self.db).credentials(user_id)
        if credentials is None:
            raise AptumError("Save your AI API key in Settings before the review with AI")
        return ProviderModel(credentials.provider, credentials.model, credentials.api_key.get_secret_value())
