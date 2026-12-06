from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONType, PKType, UTCDateTime


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("proposal_id", "reviewer_id", name="uq_reviews_proposal_reviewer"),
        CheckConstraint("rating BETWEEN 1 AND 5", name="ck_reviews_rating"),
        CheckConstraint("reviewer_id != reviewee_id", name="ck_reviews_not_self"),
        Index("idx_reviews_reviewee", "reviewee_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    proposal_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("proposals.id", ondelete="CASCADE"), nullable=False
    )
    reviewer_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    reviewee_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    rating: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    condition_as_described: Mapped[bool | None] = mapped_column(
        Boolean, nullable=True, default=None
    )
    timeliness_ok: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    comment: Mapped[str] = mapped_column(String(600), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())


class TrustEvent(Base):
    __tablename__ = "trust_events"
    __table_args__ = (Index("idx_trust_events_user", "user_id", "created_at"),)

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    ref_id: Mapped[int | None] = mapped_column(PKType, nullable=True, default=None)
    score_after: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    tier_after: Mapped[str] = mapped_column(String(24), nullable=False)
    details: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
