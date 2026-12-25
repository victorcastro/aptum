from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from aptum_api.core.exceptions import ConflictError, NotFoundError
from aptum_api.modules.profile import policy
from aptum_api.modules.profile.duplicate import copy_categories, copy_cv, copy_profile
from aptum_api.modules.profile.models import Profile
from aptum_api.modules.profile.repository import ProfileRepository
from aptum_api.modules.profile.schemas import ProfileCreate, ProfileRename
from aptum_api.modules.profile.service import ProfileService
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository
from aptum_api.modules.users.repository import UserRepository


class ProfilesService:
    """The user's set of profiles; `ProfileService` handles the CV of one. Every write locks the
    user row first, so concurrent requests cannot exceed the limit or leave no default."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.repository = ProfileRepository(db)
        self.categories = SkillCategoryRepository(db)
        self.users = UserRepository(db)

    def list_for(self, user_id: int) -> list[Profile]:
        ProfileService(self.db).get_or_create(user_id)
        return self.repository.list_by_user(user_id)

    def create(self, user_id: int, data: ProfileCreate) -> Profile:
        """Empty, or a full copy of `source_profile_id`. Never the default."""
        ProfileService(self.db).get_or_create(user_id)
        profiles = self._locked(user_id)
        source = None if data.source_profile_id is None else self._pick(profiles, data.source_profile_id)
        policy.check_can_add(len(profiles))
        policy.check_name(data.name, profiles)
        try:
            if source is None:
                profile = self.repository.add(Profile(user_id=user_id, name=data.name, is_default=False))
            else:
                profile = self._duplicate(source, data.name)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise ConflictError("The CV could not be created because its data changed; try again") from exc
        self.db.refresh(profile)
        return profile

    def rename(self, user_id: int, profile_id: UUID, data: ProfileRename) -> Profile:
        profiles = self._locked(user_id)
        profile = self._pick(profiles, profile_id)
        policy.check_name(data.name, profiles, profile.id)
        profile.name = data.name
        return self._save(profile)

    def set_default(self, user_id: int, profile_id: UUID) -> Profile:
        profiles = self._locked(user_id)
        profile = self._pick(profiles, profile_id)
        for other in profiles:
            if other is not profile:
                other.is_default = False
        self.db.flush()
        profile.is_default = True
        return self._save(profile)

    def delete(self, user_id: int, profile_id: UUID) -> None:
        """With its whole CV, through the foreign keys."""
        profile = self._pick(self._locked(user_id), profile_id)
        policy.check_can_delete(profile)
        self.repository.delete_row(profile)
        self.db.commit()

    def _duplicate(self, source: Profile, name: str) -> Profile:
        profile = self.repository.add(copy_profile(source, name))
        self.db.flush()
        categories = copy_categories(self.categories.list_for(source.id), profile.id)
        self.db.add_all(categories.values())
        self.db.flush()
        copy_cv(source, profile, categories)
        return profile

    def _locked(self, user_id: int) -> list[Profile]:
        self.users.get_for_update(user_id)
        return self.repository.list_by_user(user_id)

    @staticmethod
    def _pick(profiles: list[Profile], profile_id: UUID) -> Profile:
        for profile in profiles:
            if profile.id == profile_id:
                return profile
        raise NotFoundError("CV not found")

    def _save(self, profile: Profile) -> Profile:
        self.db.commit()
        self.db.refresh(profile)
        return profile
