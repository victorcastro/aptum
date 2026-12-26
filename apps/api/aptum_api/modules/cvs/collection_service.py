from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from aptum_api.core.exceptions import ConflictError, NotFoundError
from aptum_api.modules.cvs import policy
from aptum_api.modules.cvs.duplicate import copy_categories, copy_cv, copy_cv_rows
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.cvs.repository import CVRepository
from aptum_api.modules.cvs.schemas import CVCreate, CVRename
from aptum_api.modules.cvs.service import CVService
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository
from aptum_api.modules.users.repository import UserRepository


class CVCollectionService:
    """The user's set of CVs; `CVService` handles the content of one. Every write locks the
    user row first, so concurrent requests cannot exceed the limit or leave no default."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.repository = CVRepository(db)
        self.categories = SkillCategoryRepository(db)
        self.users = UserRepository(db)

    def list_for(self, user_id: int) -> list[CV]:
        CVService(self.db).get_or_create(user_id)
        return self.repository.list_by_user(user_id)

    def create(self, user_id: int, data: CVCreate) -> CV:
        """Empty, or a full copy of `source_cv_id`. Never the default."""
        CVService(self.db).get_or_create(user_id)
        cvs = self._locked(user_id)
        source = None if data.source_cv_id is None else self._pick(cvs, data.source_cv_id)
        policy.check_can_add(len(cvs))
        policy.check_name(data.name, cvs)
        try:
            if source is None:
                cv = self.repository.add(CV(user_id=user_id, name=data.name, is_default=False))
            else:
                cv = self._duplicate(source, data.name)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise ConflictError("The CV could not be created because its data changed; try again") from exc
        self.db.refresh(cv)
        return cv

    def rename(self, user_id: int, cv_id: UUID, data: CVRename) -> CV:
        cvs = self._locked(user_id)
        cv = self._pick(cvs, cv_id)
        policy.check_name(data.name, cvs, cv.id)
        cv.name = data.name
        return self._save(cv)

    def set_default(self, user_id: int, cv_id: UUID) -> CV:
        cvs = self._locked(user_id)
        cv = self._pick(cvs, cv_id)
        for other in cvs:
            if other is not cv:
                other.is_default = False
        self.db.flush()
        cv.is_default = True
        return self._save(cv)

    def delete(self, user_id: int, cv_id: UUID) -> None:
        """With everything in it, through the foreign keys."""
        cv = self._pick(self._locked(user_id), cv_id)
        policy.check_can_delete(cv)
        self.repository.delete_row(cv)
        self.db.commit()

    def _duplicate(self, source: CV, name: str) -> CV:
        cv = self.repository.add(copy_cv(source, name))
        self.db.flush()
        categories = copy_categories(self.categories.list_for(source.id), cv.id)
        self.db.add_all(categories.values())
        self.db.flush()
        copy_cv_rows(source, cv, categories)
        return cv

    def _locked(self, user_id: int) -> list[CV]:
        self.users.get_for_update(user_id)
        return self.repository.list_by_user(user_id)

    @staticmethod
    def _pick(cvs: list[CV], cv_id: UUID) -> CV:
        for cv in cvs:
            if cv.id == cv_id:
                return cv
        raise NotFoundError("CV not found")

    def _save(self, cv: CV) -> CV:
        self.db.commit()
        self.db.refresh(cv)
        return cv
