from sqlalchemy import Boolean, ForeignKey, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from aptum_api.db.base import Base, TimestampMixin


class UserAiSettings(TimestampMixin, Base):
    __tablename__ = "user_ai_settings"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    provider: Mapped[str] = mapped_column(String(20))
    model: Mapped[str] = mapped_column(String(128))
    api_key_encrypted: Mapped[str] = mapped_column(Text)
    api_key_hint: Mapped[str] = mapped_column(String(4))
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
