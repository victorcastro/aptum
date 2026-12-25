from sqlalchemy import Boolean, CheckConstraint, ForeignKey, String, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from aptum_api.common.enums import UserRole
from aptum_api.db.base import Base, TimestampMixin
from aptum_api.modules.roles.models import Role


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("email = lower(btrim(email))", name="email_normalized"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), default=None)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id", ondelete="RESTRICT"), index=True)

    role: Mapped[Role] = relationship(lazy="joined", innerjoin=True)

    @property
    def role_name(self) -> str:
        return self.role.name

    @property
    def permissions(self) -> frozenset[str]:
        return self.role.permission_codes

    @property
    def is_admin(self) -> bool:
        return self.role.name == UserRole.admin
