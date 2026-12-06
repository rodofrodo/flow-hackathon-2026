from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONType, PKType, UTCDateTime
from app.core.enums import CashPayer, MessageType, ProposalStatus


class Proposal(Base):
    __tablename__ = "proposals"
    __table_args__ = (
        CheckConstraint(
            "settlement_mode IN ('BARTER_ONLY', 'BARTER_WITH_CASH', 'CASH_ONLY')",
            name="ck_proposals_settlement_mode",
        ),
        CheckConstraint("cash_adjustment_grosze >= 0", name="ck_proposals_cash_adjustment"),
        CheckConstraint(
            "cash_payer IN ('NONE', 'PROPOSER', 'LISTING_AUTHOR')", name="ck_proposals_cash_payer"
        ),
        CheckConstraint(
            "cash_adjustment_grosze = 0 OR cash_payer != 'NONE'",
            name="ck_proposals_cash_payer_required",
        ),
        CheckConstraint("computed_match_score BETWEEN 0 AND 100", name="ck_proposals_match_score"),
        CheckConstraint(
            "status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', "
            "'COMPLETED', 'DISPUTED', 'CANCELLED')",
            name="ck_proposals_status",
        ),
        Index(
            "uq_active_proposal_pair",
            "listing_id",
            "proposer_id",
            unique=True,
            postgresql_where=text("status IN ('PENDING', 'ACCEPTED')"),
            sqlite_where=text("status IN ('PENDING', 'ACCEPTED')"),
        ),
        Index("idx_proposals_listing", "listing_id", "status"),
        Index("idx_proposals_proposer", "proposer_id", "status"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    listing_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    proposer_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    offered_listing_id: Mapped[int | None] = mapped_column(
        PKType, ForeignKey("listings.id", ondelete="SET NULL"), nullable=True, default=None
    )
    offered_capability_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("capabilities.id", ondelete="SET NULL"), nullable=True, default=None
    )
    offered_summary: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    settlement_mode: Mapped[str] = mapped_column(String(24), nullable=False)
    cash_adjustment_grosze: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cash_payer: Mapped[str] = mapped_column(
        String(16), nullable=False, default=CashPayer.NONE.value
    )
    computed_match_score: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    score_breakdown_snapshot: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default=ProposalStatus.PENDING.value
    )
    accepted_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True, default=None)
    disputed_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True, default=None)
    fault_user_id: Mapped[int | None] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, default=None
    )
    proposer_confirmed_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), nullable=True, default=None
    )
    author_confirmed_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), nullable=True, default=None
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), nullable=True, default=None
    )
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)


class ProposalMessage(Base):
    __tablename__ = "proposal_messages"
    __table_args__ = (
        CheckConstraint(
            "message_type IN ('TEXT', 'TERMS_SUMMARY', 'SYSTEM_EVENT')",
            name="ck_proposal_messages_type",
        ),
        Index("idx_proposal_messages_thread", "proposal_id", "created_at", "id"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    proposal_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("proposals.id", ondelete="CASCADE"), nullable=False
    )
    sender_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    message_type: Mapped[str] = mapped_column(
        String(16), nullable=False, default=MessageType.TEXT.value
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[dict] = mapped_column("metadata", JSONType, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
