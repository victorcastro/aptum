"""v0.8.0 cv target role

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-26 21:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("cvs", sa.Column("target_role", sa.String(length=255), nullable=True))


def downgrade() -> None:
    op.drop_column("cvs", "target_role")
