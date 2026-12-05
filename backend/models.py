from datetime import datetime
from sqlalchemy import ForeignKey, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(unique=True, index=True)
    password_hash: Mapped[str]
    name: Mapped[str | None] = mapped_column(default=None)  # Opcjonalne imię / nazwa profilu
    community: Mapped[str]  # Miejscowość / okolica (np. Gliwice)
    is_producer: Mapped[bool] = mapped_column(default=False)  # Flaga: Jestem lokalnym rolnikiem / wytwórcą
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class CatalogItem(Base):  # Słownik rzeczy i usług
    __tablename__ = "catalog_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    kind: Mapped[str]  # item / service / community


class UserSkill(Base):
    __tablename__ = "user_skills"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    item_id: Mapped[int] = mapped_column(
        ForeignKey("catalog_items.id"), primary_key=True
    )


class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str]
    description: Mapped[str] = mapped_column(default="")
    time_mode: Mapped[str] = mapped_column(default="FLEXIBLE")  # FLEXIBLE lub STRICT
    starts_at: Mapped[datetime | None]
    ends_at: Mapped[datetime | None]
    active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ListingItem(Base):  # Co ogłoszenie daje i czego chce
    __tablename__ = "listing_items"
    __table_args__ = (UniqueConstraint("listing_id", "item_id", "side"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id"))
    item_id: Mapped[int] = mapped_column(ForeignKey("catalog_items.id"))
    side: Mapped[str]  # OFFER / WANT


class SponsoredBoost(Base):
    __tablename__ = "sponsored_boosts"

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("catalog_items.id"))
    sponsor_name: Mapped[str]
    multiplier: Mapped[float]
    starts_at: Mapped[datetime]
    ends_at: Mapped[datetime]


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[int] = mapped_column(primary_key=True)
    status: Mapped[str] = mapped_column(default="PROPOSED")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class MatchMember(Base):  # Kto bierze udział w wymianie
    __tablename__ = "match_members"

    match_id: Mapped[int] = mapped_column(
        ForeignKey("matches.id"), primary_key=True
    )
    listing_id: Mapped[int] = mapped_column(
        ForeignKey("listings.id"), primary_key=True
    )
    accepted: Mapped[bool] = mapped_column(default=False)