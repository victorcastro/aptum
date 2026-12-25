from typing import Protocol
from uuid import UUID

from sqlalchemy.orm import Session

from aptum_api.modules.embeddings.repository import EmbeddingsRepository


class EmbeddingClient(Protocol):
    def embed(self, text: str) -> list[float]: ...


class NullEmbeddingClient:
    def embed(self, text: str) -> list[float]:
        return []


class EmbeddingsService:
    def __init__(self, db: Session, client: EmbeddingClient) -> None:
        self.db = db
        self.repository = EmbeddingsRepository(db)
        self.client = client

    def embed_profile(self, profile_id: UUID, text: str) -> None:
        self.repository.set_profile_embedding(profile_id, self.client.embed(text))
        self.db.commit()
