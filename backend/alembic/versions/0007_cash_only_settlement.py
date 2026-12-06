"""Add CASH_ONLY settlement mode to listings and proposals check constraints.

Revision ID: 0007_cash_only_settlement
Revises: 0006_listing_categories
Create Date: 2026-12-06 09:50:00+00:00
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0007_cash_only_settlement"
down_revision: str | Sequence[str] | None = "0006_listing_categories"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_OLD_MODES = "'BARTER_ONLY', 'BARTER_WITH_CASH'"
_NEW_MODES = "'BARTER_ONLY', 'BARTER_WITH_CASH', 'CASH_ONLY'"


def _swap_settlement_constraints(modes_sql: str) -> None:
    with op.batch_alter_table("listings") as batch_op:
        batch_op.drop_constraint("ck_listings_settlement_mode", type_="check")
        batch_op.create_check_constraint(
            "ck_listings_settlement_mode",
            f"settlement_mode IN ({modes_sql})",
        )

    with op.batch_alter_table("proposals") as batch_op:
        batch_op.drop_constraint("ck_proposals_settlement_mode", type_="check")
        batch_op.create_check_constraint(
            "ck_proposals_settlement_mode",
            f"settlement_mode IN ({modes_sql})",
        )


def upgrade() -> None:
    _swap_settlement_constraints(_NEW_MODES)


def downgrade() -> None:
    _swap_settlement_constraints(_OLD_MODES)
