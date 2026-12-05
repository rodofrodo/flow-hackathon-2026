from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, TypeDecorator, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from core.config import settings
from db.database import Base
from levels import compute_level_info


class UTCDateTime(TypeDecorator):
    """Store UTC datetimes consistently across PostgreSQL and SQLite."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            utc_val = value.replace(tzinfo=timezone.utc)
        else:
            utc_val = value.astimezone(timezone.utc)
        if dialect.name == "sqlite":
            return utc_val.replace(tzinfo=None)
        return utc_val

    def process_result_value(self, value: datetime | None, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(unique=True, index=True)
    password_hash: Mapped[str]
    name: Mapped[str | None] = mapped_column(default=None)
    username: Mapped[str | None] = mapped_column(unique=True, default=None)
    bio: Mapped[str] = mapped_column(default="")
    avatar_url: Mapped[str] = mapped_column(default="")
    community: Mapped[str] = mapped_column(default=settings.default_location_label)
    location_lat: Mapped[float] = mapped_column(default=settings.default_location_lat)
    location_lng: Mapped[float] = mapped_column(default=settings.default_location_lng)
    reputation_score: Mapped[float] = mapped_column(default=settings.default_reputation)
    xp: Mapped[int] = mapped_column(default=0)
    is_producer: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())

    @property
    def points(self) -> int:
        return self.xp

    @property
    def level(self) -> int:
        return compute_level_info(self.xp)["level"]


class CatalogItem(Base):
    __tablename__ = "catalog_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    kind: Mapped[str]  # item / service / community
    type: Mapped[str] = mapped_column(default="PRODUCT")  # SKILL / PRODUCE / PRODUCT / COMMUNITY
    default_unit: Mapped[str] = mapped_column(default="szt.")
    base_market_points: Mapped[int] = mapped_column(default=50)


class UserSkill(Base):
    __tablename__ = "user_skills"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    item_id: Mapped[int] = mapped_column(
        ForeignKey("catalog_items.id", ondelete="CASCADE"), primary_key=True
    )
    proficiency_level: Mapped[int] = mapped_column(default=3)
    is_active: Mapped[bool] = mapped_column(default=True)


class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str]
    description: Mapped[str] = mapped_column(default="")
    pillar: Mapped[str] = mapped_column(default="przedmioty")  # przedmioty / uslugi / spolecznosc
    status: Mapped[str] = mapped_column(default="ACTIVE")  # ACTIVE / PAUSED / CLOSED
    time_mode: Mapped[str] = mapped_column(default="FLEXIBLE")  # FLEXIBLE or STRICT
    starts_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), default=None)
    ends_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), default=None)
    location_label: Mapped[str] = mapped_column(default=settings.default_location_label)
    location_lat: Mapped[float] = mapped_column(default=settings.default_location_lat)
    location_lng: Mapped[float] = mapped_column(default=settings.default_location_lng)
    active: Mapped[bool] = mapped_column(default=True)
    completion_xp_awarded: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())


class ListingItem(Base):
    __tablename__ = "listing_items"
    __table_args__ = (UniqueConstraint("listing_id", "item_id", "side"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id", ondelete="CASCADE"))
    item_id: Mapped[int] = mapped_column(ForeignKey("catalog_items.id", ondelete="CASCADE"))
    side: Mapped[str]  # OFFER / WANT
    quantity: Mapped[float] = mapped_column(default=1.0)
    unit: Mapped[str | None] = mapped_column(default=None)
    weight: Mapped[float] = mapped_column(default=1.0)


class SponsoredBoost(Base):
    __tablename__ = "sponsored_boosts"

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("catalog_items.id", ondelete="CASCADE"))
    sponsor_name: Mapped[str]
    multiplier: Mapped[float]
    starts_at: Mapped[datetime] = mapped_column(UTCDateTime())
    ends_at: Mapped[datetime] = mapped_column(UTCDateTime())


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int | None] = mapped_column(
        ForeignKey("listings.id", ondelete="CASCADE"), default=None
    )
    candidate_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), default=None
    )
    note: Mapped[str] = mapped_column(default="")
    match_score: Mapped[int] = mapped_column(default=0)
    status: Mapped[str] = mapped_column(default="PENDING")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
    updated_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), default=None)


class MatchMember(Base):
    __tablename__ = "match_members"

    match_id: Mapped[int] = mapped_column(
        ForeignKey("matches.id", ondelete="CASCADE"), primary_key=True
    )
    listing_id: Mapped[int] = mapped_column(
        ForeignKey("listings.id", ondelete="CASCADE"), primary_key=True
    )
    accepted: Mapped[bool] = mapped_column(default=False)


class MatchOfferedItem(Base):
    __tablename__ = "match_offered_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    item_id: Mapped[int] = mapped_column(ForeignKey("catalog_items.id", ondelete="CASCADE"))
    quantity: Mapped[float] = mapped_column(default=1.0)


class MatchMessage(Base):
    __tablename__ = "match_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    sender_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    sender_role: Mapped[str]  # "candidate" or "author"
    sender_name: Mapped[str]
    text: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
