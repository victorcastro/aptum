"""v0.10.0 project order and ai switch

Revision ID: 0006
Revises: 0005
Create Date: 2027-01-01 12:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("projects", sa.Column("position", sa.Integer(), nullable=True))
    op.execute(
        """
        UPDATE projects SET position = ordered.position
        FROM (SELECT id, row_number() OVER (PARTITION BY cv_id ORDER BY id) AS position FROM projects) AS ordered
        WHERE projects.id = ordered.id
        """
    )
    op.alter_column("projects", "position", nullable=False)
    op.add_column(
        "user_ai_settings", sa.Column("is_enabled", sa.Boolean(), server_default=sa.text("true"), nullable=False)
    )


def downgrade() -> None:
    op.drop_column("user_ai_settings", "is_enabled")
    op.drop_column("projects", "position")
