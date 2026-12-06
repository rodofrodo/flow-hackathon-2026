"""Store WebP media bytes directly in database media_assets.content.

Revision ID: 0004_media_content_in_db
Revises: 0003_stage3_tx_reputation
Create Date: 2026-12-06 02:55:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0004_media_content_in_db"
down_revision: str | Sequence[str] | None = "0003_stage3_tx_reputation"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("media_assets", sa.Column("content", sa.LargeBinary(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("media_assets") as batch_op:
        batch_op.drop_column("content")
