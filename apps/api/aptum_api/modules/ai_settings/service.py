from sqlalchemy.orm import Session

from aptum_api.ai.providers import ProviderClient
from aptum_api.ai.schemas import AiModelsRead
from aptum_api.common.enums import AiProvider
from aptum_api.core.encryption import UnreadableSecretError, decrypt, encrypt
from aptum_api.core.exceptions import AptumError, ConflictError
from aptum_api.modules.ai_settings.models import UserAiSettings
from aptum_api.modules.ai_settings.repository import AiSettingsRepository
from aptum_api.modules.ai_settings.schemas import (
    AiCredentials,
    AiModelsRequest,
    AiSettingsRead,
    AiSettingsUpdate,
    AiSwitchUpdate,
)


class AiSettingsService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repository = AiSettingsRepository(db)

    def read(self, user_id: int) -> AiSettingsRead:
        settings = self.repository.find(user_id)
        if settings is None:
            return AiSettingsRead(provider=None, model=None, api_key_hint=None, is_enabled=False)
        return AiSettingsRead(
            provider=AiProvider(settings.provider),
            model=settings.model,
            api_key_hint=settings.api_key_hint,
            is_enabled=settings.is_enabled,
        )

    def models(self, user_id: int, data: AiModelsRequest) -> AiModelsRead:
        api_key = data.api_key or self._saved_key(user_id, data.provider)[0]
        self.db.commit()
        return ProviderClient(data.provider, api_key).list_models()

    def save(self, user_id: int, data: AiSettingsUpdate) -> AiSettingsRead:
        if data.api_key is None:
            api_key, encrypted = self._saved_key(user_id, data.provider)
        else:
            api_key, encrypted = data.api_key, encrypt(data.api_key)
        self.db.commit()
        ProviderClient(data.provider, api_key).check_model(data.model)
        settings = self.repository.find(user_id)
        if data.api_key is None and (
            settings is None or settings.api_key_encrypted != encrypted
        ):
            raise ConflictError(
                "Your AI API key changed while it was being tested; try again"
            )
        if settings is None:
            settings = UserAiSettings(user_id=user_id, is_enabled=True)
            self.repository.add(settings)
        settings.provider = data.provider.value
        settings.model = data.model
        settings.api_key_encrypted = encrypted
        settings.api_key_hint = api_key[-4:]
        self.db.commit()
        return self.read(user_id)

    def switch(self, user_id: int, data: AiSwitchUpdate) -> AiSettingsRead:
        settings = self.repository.find(user_id)
        if settings is None:
            raise AptumError("Save your AI API key before turning AI on or off")
        settings.is_enabled = data.is_enabled
        self.db.commit()
        return self.read(user_id)

    def delete(self, user_id: int) -> None:
        settings = self.repository.find(user_id)
        if settings is not None:
            self.repository.delete(settings)
            self.db.commit()

    def credentials(self, user_id: int) -> AiCredentials | None:
        """For the AI features: the provider, model and key in clear, or None when the user has not saved one.
        Raises an error when the user turned AI off."""
        settings = self.repository.find(user_id)
        if settings is None:
            return None
        if not settings.is_enabled:
            raise AptumError("AI is turned off; turn it on in AI Assistant")
        return AiCredentials(
            provider=AiProvider(settings.provider),
            model=settings.model,
            api_key=self._decrypt(settings),
        )

    def _saved_key(self, user_id: int, provider: AiProvider) -> tuple[str, str]:
        settings = self.repository.find(user_id)
        if settings is None or settings.provider != provider.value:
            raise AptumError("Enter the API key of this provider")
        return self._decrypt(settings), settings.api_key_encrypted

    def _decrypt(self, settings: UserAiSettings) -> str:
        try:
            return decrypt(settings.api_key_encrypted)
        except UnreadableSecretError as exc:
            raise ConflictError(
                "Your AI API key can no longer be read; save it again in AI Assistant"
            ) from exc
