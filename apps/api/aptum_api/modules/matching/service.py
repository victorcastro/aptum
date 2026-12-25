from datetime import UTC, datetime
from typing import Protocol
from uuid import UUID

from sqlalchemy.orm import Session

from aptum_api.modules.cv.ats.years import locked_facts_prompt, years_of_experience
from aptum_api.modules.embeddings.service import EmbeddingClient
from aptum_api.modules.matching.schemas import MatchResult
from aptum_api.modules.profile.repository import ProfileRepository


class LLMClient(Protocol):
    def generate(self, prompt: str) -> str: ...


class NullLLMClient:
    def generate(self, prompt: str) -> str:
        return ""


def cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = sum(x * x for x in a) ** 0.5
    norm_b = sum(y * y for y in b) ** 0.5
    return dot / (norm_a * norm_b) if norm_a and norm_b else 0.0


class MatchingService:
    """`profile_id` is the profile the client chose; None is the user's default."""

    def __init__(
        self,
        db: Session,
        embedding_client: EmbeddingClient,
        llm_client: LLMClient,
        profile_id: UUID | None = None,
    ) -> None:
        self.profiles = ProfileRepository(db)
        self.profile_id = profile_id
        self.embedding_client = embedding_client
        self.llm_client = llm_client

    def match(self, user_id: int, job_description: str) -> MatchResult:
        profile = self.profiles.find_selected(user_id, self.profile_id)
        profile_embedding = profile.embedding if profile is not None else None
        job_embedding = self.embedding_client.embed(job_description)

        score = (
            cosine_similarity(profile_embedding, job_embedding) if profile_embedding else 0.0
        )
        prompt = f"Tailor this candidate's CV for the following job:\n{job_description}"
        if profile is not None:
            today = datetime.now(UTC).date()
            prompt += "\n\n" + locked_facts_prompt(years_of_experience(profile.experiences, today))
        tailored_cv = self.llm_client.generate(prompt)
        return MatchResult(score=score, tailored_cv=tailored_cv)
