import logging
from dataclasses import asdict
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import OperationalError, SQLAlchemyError
from sqlalchemy.orm import Session

from aptum_api.ai.generation import StructuredModel
from aptum_api.ai.provider_model import ProviderModel
from aptum_api.ai.runtime import PausableRun
from aptum_api.core.exceptions import (
    AptumError,
    ConflictError,
    NotFoundError,
    is_connection_failure,
)
from aptum_api.modules.ai_settings.service import AiSettingsService
from aptum_api.modules.commons.repository import CommonsRepository
from aptum_api.modules.cv_import.cleaning import Catalogs
from aptum_api.modules.cv_import.draft import check_selection
from aptum_api.modules.cv_import.graph import ImportContext, ImportState, import_graph
from aptum_api.modules.cv_import.reader import read_cv_file
from aptum_api.modules.cv_import.schemas import CVImportConfirm, CVImportRead
from aptum_api.modules.cv_import.store import PendingImport, imports
from aptum_api.modules.cvs.checks import is_empty_cv
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.cvs.repository import CVRepository
from aptum_api.modules.cvs.service import CVService
from aptum_api.modules.cvs.write_cv import write_cv

logger = logging.getLogger(__name__)


def _check_empty(cv: CV) -> None:
    if not is_empty_cv(cv):
        raise ConflictError("This CV already has content; import the file into an empty CV")


class CVImportService:
    def __init__(self, db: Session, cv_id: UUID | None = None) -> None:
        self.db = db
        self.cv_id = cv_id

    def start(self, user_id: int, filename: str, content: bytes) -> CVImportRead:
        cv = CVService(self.db, self.cv_id).get_or_create(user_id)
        _check_empty(cv)
        model = self._model(user_id)
        cv_id = cv.id
        state: ImportState = {
            "current_name": {"first_name": cv.first_name, "last_name": cv.last_name},
            "catalogs": asdict(self._catalogs()),
        }
        self.db.commit()
        pending = imports.open(user_id, cv_id, PausableRun(import_graph()))
        try:
            state["source"] = read_cv_file(filename, content)
            return self._draft(pending, state, model)
        except BaseException:
            imports.remove(pending)
            raise

    def confirm(self, user_id: int, import_id: UUID, data: CVImportConfirm) -> CV:
        cv = CVRepository(self.db).find_selected(user_id, self.cv_id)
        if cv is None:
            raise NotFoundError("CV not found")
        pending = imports.claim(import_id, user_id, cv.id)
        try:
            check_selection(pending.payload, data.item_ids, data.answers)
            result = pending.run.resume(data.model_dump())
            self._save(user_id, pending.subject_id, result["content"])
        except BaseException:
            imports.release(pending)
            raise
        imports.remove(pending)
        self.db.refresh(cv)
        return cv

    def cancel(self, user_id: int, import_id: UUID) -> None:
        imports.remove(imports.claim(import_id, user_id))

    def _model(self, user_id: int) -> StructuredModel:
        credentials = AiSettingsService(self.db).credentials(user_id)
        if credentials is None:
            raise AptumError("Save your AI API key in AI Assistant before importing a CV")
        return ProviderModel(credentials.provider, credentials.model, credentials.api_key.get_secret_value())

    def _catalogs(self) -> Catalogs:
        commons = CommonsRepository(self.db)
        return Catalogs(
            degrees=[degree.name for degree in commons.list_degrees()],
            languages={language.code: language.name for language in commons.list_languages()},
            levels={level.code: level.name for level in commons.list_language_levels()},
        )

    @staticmethod
    def _draft(pending: PendingImport, state: ImportState, model: StructuredModel) -> CVImportRead:
        result = pending.run.start(state, ImportContext(model))
        entries = result["entries"]
        if not entries:
            raise AptumError("No CV data was found in this file")
        return CVImportRead(
            id=pending.id,
            items=[entry["item"] for entry in entries],
            questions=[question for entry in entries for question in entry["questions"]],
            notices=result["notices"],
            expires_at=imports.wait_for_user(pending, entries),
        )

    def _save(self, user_id: int, cv_id: UUID, content: dict[str, Any]) -> None:
        try:
            cv = self._lock(user_id, cv_id)
            _check_empty(cv)
            write_cv(self.db, cv, content, created_by=user_id)
            self.db.commit()
        except SQLAlchemyError as exc:
            self.db.rollback()
            if isinstance(exc, OperationalError) and is_connection_failure(exc):
                raise
            logger.error("An imported CV could not be saved: %s", type(exc).__name__)
            raise ConflictError("The CV could not be saved; try again") from None
        except BaseException:
            self.db.rollback()
            raise

    def _lock(self, user_id: int, cv_id: UUID) -> CV:
        self.db.expire_all()
        query = select(CV).where(CV.id == cv_id, CV.user_id == user_id).with_for_update(of=CV)
        cv = self.db.scalars(query).first()
        if cv is None:
            raise NotFoundError("CV not found")
        return cv
