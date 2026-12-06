from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Double,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONType, PKType, UTCDateTime
from app.core.enums import (
    FulfillmentMode,
    ListingStatus,
    OemRefType,
    SettlementMode,
    UrgencyMode,
)


class VehicleMake(Base):
    __tablename__ = "vehicle_makes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    sort_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=100)


class Listing(Base):
    __tablename__ = "listings"
    __table_args__ = (
        CheckConstraint(
            "listing_type IN ('PART_CORE', 'PART_WORKING', 'SERVICE')",
            name="ck_listings_type",
        ),
        CheckConstraint(
            "part_category IN ('TURBOCHARGER', 'INJECTOR', 'ALTERNATOR', 'STARTER', "
            "'STEERING_RACK', 'DPF_FAP', 'ECU_ELECTRONICS', 'BRAKE_CALIPER', 'GEARBOX', "
            "'AC_COMPRESSOR', 'ENGINE_COMPONENT', 'BODY_LIGHTING', 'SUSPENSION', "
            "'WHEELS_TIRES', 'INTERIOR', 'WORKSHOP_SERVICE', 'OTHER')",
            name="ck_listings_part_category",
        ),
        CheckConstraint(
            "condition IN ('CORE_COMPLETE', 'CORE_DAMAGED_HOUSING', 'USED_WORKING', "
            "'REMANUFACTURED', 'NEW_DEAD_STOCK', 'NOT_APPLICABLE')",
            name="ck_listings_condition",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'EXPIRED', 'COMPLETED', 'ARCHIVED')",
            name="ck_listings_status",
        ),
        CheckConstraint(
            "settlement_mode IN ('BARTER_ONLY', 'BARTER_WITH_CASH', 'CASH_ONLY')",
            name="ck_listings_settlement_mode",
        ),
        CheckConstraint("estimated_value_grosze >= 0", name="ck_listings_estimated_value"),
        CheckConstraint(
            "max_cash_adjustment_grosze IS NULL OR max_cash_adjustment_grosze >= 0",
            name="ck_listings_max_cash_adjustment",
        ),
        CheckConstraint(
            "year_from IS NULL OR (year_from BETWEEN 1950 AND 2100)",
            name="ck_listings_year_from",
        ),
        CheckConstraint(
            "year_to IS NULL OR (year_to BETWEEN 1950 AND 2100)",
            name="ck_listings_year_to",
        ),
        CheckConstraint(
            "year_from IS NULL OR year_to IS NULL OR year_to >= year_from",
            name="ck_listings_year_range",
        ),
        CheckConstraint("urgency_mode IN ('FLEXIBLE', 'URGENT')", name="ck_listings_urgency_mode"),
        CheckConstraint(
            "urgency_mode != 'URGENT' OR available_until IS NOT NULL",
            name="ck_listings_urgent_until",
        ),
        CheckConstraint(
            "available_from IS NULL OR available_until IS NULL OR available_until > available_from",
            name="ck_listings_available_range",
        ),
        CheckConstraint(
            "fulfillment_mode IN ('LOCAL_PICKUP', 'SHIPPING', 'BOTH', 'ON_SITE_SERVICE')",
            name="ck_listings_fulfillment_mode",
        ),
        Index(
            "idx_listings_active_feed",
            "status",
            "listing_type",
            "part_category",
            "created_at",
            postgresql_where=text("status = 'ACTIVE'"),
            sqlite_where=text("status = 'ACTIVE'"),
        ),
        Index(
            "idx_listings_urgent_expiry",
            "available_until",
            postgresql_where=text("status = 'ACTIVE' AND urgency_mode = 'URGENT'"),
            sqlite_where=text("status = 'ACTIVE' AND urgency_mode = 'URGENT'"),
        ),
        Index("idx_listings_vehicle", "vehicle_make_id", "year_from", "year_to"),
        Index("idx_listings_author", "author_id", "status"),
        Index("idx_listings_geo", "location_lat", "location_lng"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    author_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    listing_type: Mapped[str] = mapped_column(String(16), nullable=False)
    part_category: Mapped[str] = mapped_column(String(32), nullable=False)
    condition: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default=ListingStatus.ACTIVE.value
    )
    settlement_mode: Mapped[str] = mapped_column(
        String(24), nullable=False, default=SettlementMode.BARTER_WITH_CASH.value
    )
    estimated_value_grosze: Mapped[int] = mapped_column(Integer, nullable=False)
    max_cash_adjustment_grosze: Mapped[int | None] = mapped_column(
        Integer, nullable=True, default=None
    )
    oem_number: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    oem_normalized: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    vehicle_make_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("vehicle_makes.id", ondelete="SET NULL"), nullable=True, default=None
    )
    model_name: Mapped[str | None] = mapped_column(String(80), nullable=True, default=None)
    engine_spec: Mapped[str | None] = mapped_column(String(80), nullable=True, default=None)
    year_from: Mapped[int | None] = mapped_column(SmallInteger, nullable=True, default=None)
    year_to: Mapped[int | None] = mapped_column(SmallInteger, nullable=True, default=None)
    external_vehicle_id: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    condition_checklist: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    urgency_mode: Mapped[str] = mapped_column(
        String(16), nullable=False, default=UrgencyMode.FLEXIBLE.value
    )
    available_from: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), nullable=True, default=None
    )
    available_until: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), nullable=True, default=None
    )
    fulfillment_mode: Mapped[str] = mapped_column(
        String(24), nullable=False, default=FulfillmentMode.BOTH.value
    )
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    location_lat: Mapped[float] = mapped_column(Double, nullable=False)
    location_lng: Mapped[float] = mapped_column(Double, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())


class ListingOemRef(Base):
    __tablename__ = "listing_oem_refs"
    __table_args__ = (
        UniqueConstraint("listing_id", "oem_normalized", name="uq_listing_oem_refs_pair"),
        CheckConstraint(
            "ref_type IN ('OEM_ALT', 'AFTERMARKET', 'SUPPLIER')",
            name="ck_listing_oem_refs_type",
        ),
        Index("idx_oem_refs_norm", "oem_normalized"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    listing_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    oem_number: Mapped[str] = mapped_column(String(64), nullable=False)
    oem_normalized: Mapped[str] = mapped_column(String(64), nullable=False)
    ref_type: Mapped[str] = mapped_column(
        String(16), nullable=False, default=OemRefType.OEM_ALT.value
    )


class ListingWant(Base):
    __tablename__ = "listing_wants"
    __table_args__ = (
        CheckConstraint(
            "want_type IN ('PART_CATEGORY', 'OEM', 'CAPABILITY')",
            name="ck_listing_wants_type",
        ),
        CheckConstraint(
            "part_category IS NULL OR part_category IN ('TURBOCHARGER', 'INJECTOR', "
            "'ALTERNATOR', 'STARTER', 'STEERING_RACK', 'DPF_FAP', 'ECU_ELECTRONICS', "
            "'BRAKE_CALIPER', 'GEARBOX', 'AC_COMPRESSOR', 'ENGINE_COMPONENT', "
            "'BODY_LIGHTING', 'SUSPENSION', 'WHEELS_TIRES', 'INTERIOR', "
            "'WORKSHOP_SERVICE', 'OTHER')",
            name="ck_listing_wants_part_category",
        ),
        CheckConstraint(
            "desired_condition IS NULL OR desired_condition IN ('CORE_COMPLETE', "
            "'CORE_DAMAGED_HOUSING', 'USED_WORKING', 'REMANUFACTURED', 'NEW_DEAD_STOCK', "
            "'NOT_APPLICABLE')",
            name="ck_listing_wants_desired_condition",
        ),
        CheckConstraint("priority_weight > 0", name="ck_listing_wants_priority"),
        Index("idx_listing_wants_listing", "listing_id"),
        Index("idx_listing_wants_cat", "part_category"),
        Index("idx_listing_wants_cap", "capability_id"),
        Index("idx_listing_wants_oem", "oem_normalized"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    listing_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    want_type: Mapped[str] = mapped_column(String(24), nullable=False)
    part_category: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    capability_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("capabilities.id", ondelete="SET NULL"), nullable=True, default=None
    )
    oem_normalized: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    desired_condition: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    notes: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    priority_weight: Mapped[Decimal] = mapped_column(
        Numeric(3, 2), nullable=False, default=Decimal("1.00")
    )
