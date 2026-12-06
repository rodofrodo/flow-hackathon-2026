from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    SmallInteger,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, PKType, UTCDateTime, UUIDType


class MediaAsset(Base):
    __tablename__ = "media_assets"
    __table_args__ = (
        CheckConstraint("size_bytes > 0", name="ck_media_assets_size_bytes"),
        Index("idx_media_listing_order", "listing_id", "sort_order"),
        Index("idx_media_owner", "owner_id"),
    )

    id: Mapped[str] = mapped_column(UUIDType, primary_key=True)
    owner_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    listing_id: Mapped[int | None] = mapped_column(
        PKType, ForeignKey("listings.id", ondelete="CASCADE"), nullable=True, default=None
    )
    storage_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(32), nullable=False, default="image/webp")
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    width: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    height: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    sort_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    content: Mapped[bytes | None] = mapped_column(
        LargeBinary, nullable=True, deferred=True, default=None
    )
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
