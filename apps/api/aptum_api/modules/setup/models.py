from sqlalchemy import Boolean, CheckConstraint, SmallInteger, String, false
from sqlalchemy.orm import Mapped, mapped_column

from aptum_api.db.base import Base, TimestampMixin

INSTALLATION_ID = 1


class Installation(TimestampMixin, Base):
    """The settings of this installation. A single row, written when the setup finishes."""

    __tablename__ = "installation"
    __table_args__ = (CheckConstraint("id = 1", name="single_row"),)

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, autoincrement=False, default=INSTALLATION_ID)
    name: Mapped[str] = mapped_column(String(80))
    multi_accounts: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
