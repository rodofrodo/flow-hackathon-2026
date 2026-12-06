"""Stage 3 transactions, proposal messages, reviews, and trust events.

Revision ID: 0003_stage3_tx_reputation
Revises: 0002_stage1_listings_media
Create Date: 2026-12-06 01:10:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0003_stage3_tx_reputation"
down_revision: str | Sequence[str] | None = "0002_stage1_listings_media"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pk_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")
    json_type = postgresql.JSONB().with_variant(sa.JSON(), "sqlite")

    op.create_table(
        "proposals",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("listing_id", pk_type, nullable=False),
        sa.Column("proposer_id", pk_type, nullable=False),
        sa.Column("offered_listing_id", pk_type, nullable=True),
        sa.Column("offered_capability_id", sa.Integer(), nullable=True),
        sa.Column("offered_summary", sa.String(length=300), nullable=False, server_default=""),
        sa.Column("settlement_mode", sa.String(length=24), nullable=False),
        sa.Column("cash_adjustment_grosze", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cash_payer", sa.String(length=16), nullable=False, server_default="NONE"),
        sa.Column("computed_match_score", sa.SmallInteger(), nullable=False, server_default="0"),
        sa.Column("score_breakdown_snapshot", json_type, nullable=False, server_default="{}"),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="PENDING"),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("disputed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fault_user_id", pk_type, nullable=True),
        sa.Column("proposer_confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("author_confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["listing_id"], ["listings.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["proposer_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["offered_listing_id"], ["listings.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(
            ["offered_capability_id"], ["capabilities.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(["fault_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint(
            "settlement_mode IN ('BARTER_ONLY', 'BARTER_WITH_CASH')",
            name="ck_proposals_settlement_mode",
        ),
        sa.CheckConstraint("cash_adjustment_grosze >= 0", name="ck_proposals_cash_adjustment"),
        sa.CheckConstraint(
            "cash_payer IN ('NONE', 'PROPOSER', 'LISTING_AUTHOR')",
            name="ck_proposals_cash_payer",
        ),
        sa.CheckConstraint(
            "cash_adjustment_grosze = 0 OR cash_payer != 'NONE'",
            name="ck_proposals_cash_payer_required",
        ),
        sa.CheckConstraint(
            "computed_match_score BETWEEN 0 AND 100", name="ck_proposals_match_score"
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', "
            "'COMPLETED', 'DISPUTED', 'CANCELLED')",
            name="ck_proposals_status",
        ),
    )
    op.create_index(
        "uq_active_proposal_pair",
        "proposals",
        ["listing_id", "proposer_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('PENDING', 'ACCEPTED')"),
        sqlite_where=sa.text("status IN ('PENDING', 'ACCEPTED')"),
    )
    op.create_index("idx_proposals_listing", "proposals", ["listing_id", "status"], unique=False)
    op.create_index("idx_proposals_proposer", "proposals", ["proposer_id", "status"], unique=False)

    op.create_table(
        "proposal_messages",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("proposal_id", pk_type, nullable=False),
        sa.Column("sender_id", pk_type, nullable=False),
        sa.Column("message_type", sa.String(length=16), nullable=False, server_default="TEXT"),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("metadata", json_type, nullable=False, server_default="{}"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["proposal_id"], ["proposals.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["sender_id"], ["users.id"], ondelete="CASCADE"),
        sa.CheckConstraint(
            "message_type IN ('TEXT', 'TERMS_SUMMARY', 'SYSTEM_EVENT')",
            name="ck_proposal_messages_type",
        ),
    )
    op.create_index(
        "idx_proposal_messages_thread",
        "proposal_messages",
        ["proposal_id", "created_at", "id"],
        unique=False,
    )

    op.create_table(
        "reviews",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("proposal_id", pk_type, nullable=False),
        sa.Column("reviewer_id", pk_type, nullable=False),
        sa.Column("reviewee_id", pk_type, nullable=False),
        sa.Column("rating", sa.SmallInteger(), nullable=False),
        sa.Column("condition_as_described", sa.Boolean(), nullable=True),
        sa.Column("timeliness_ok", sa.Boolean(), nullable=True),
        sa.Column("comment", sa.String(length=600), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["proposal_id"], ["proposals.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewer_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewee_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("proposal_id", "reviewer_id", name="uq_reviews_proposal_reviewer"),
        sa.CheckConstraint("rating BETWEEN 1 AND 5", name="ck_reviews_rating"),
        sa.CheckConstraint("reviewer_id != reviewee_id", name="ck_reviews_not_self"),
    )
    op.create_index("idx_reviews_reviewee", "reviews", ["reviewee_id", "created_at"], unique=False)

    op.create_table(
        "trust_events",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("user_id", pk_type, nullable=False),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("ref_id", pk_type, nullable=True),
        sa.Column("score_after", sa.SmallInteger(), nullable=False),
        sa.Column("tier_after", sa.String(length=24), nullable=False),
        sa.Column("details", json_type, nullable=False, server_default="{}"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index(
        "idx_trust_events_user", "trust_events", ["user_id", "created_at"], unique=False
    )


def downgrade() -> None:
    op.drop_index("idx_trust_events_user", table_name="trust_events")
    op.drop_table("trust_events")

    op.drop_index("idx_reviews_reviewee", table_name="reviews")
    op.drop_table("reviews")

    op.drop_index("idx_proposal_messages_thread", table_name="proposal_messages")
    op.drop_table("proposal_messages")

    op.drop_index("idx_proposals_proposer", table_name="proposals")
    op.drop_index("idx_proposals_listing", table_name="proposals")
    op.drop_index("uq_active_proposal_pair", table_name="proposals")
    op.drop_table("proposals")
