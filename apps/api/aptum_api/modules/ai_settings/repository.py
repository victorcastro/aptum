from sqlalchemy.orm import Session

from aptum_api.modules.ai_settings.models import UserAiSettings


class AiSettingsRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def find(self, user_id: int) -> UserAiSettings | None:
        return self.db.get(UserAiSettings, user_id)

    def add(self, settings: UserAiSettings) -> None:
        self.db.add(settings)

    def delete(self, settings: UserAiSettings) -> None:
        self.db.delete(settings)
