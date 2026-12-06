from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Double,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.config import settings
from app.core.database import Base, PKType, UTCDateTime, UUIDType
from app.core.enums import (
    INITIAL_TRUST_SCORE,
    SPECIALIZABLE_PART_CATEGORIES,
    AccountType,
    BusinessSegment,
    FuelType,
    TrustTier,
    UserRole,
    VerificationStatus,
)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('USER', 'ADMIN')", name="ck_users_role"),
        CheckConstraint("account_type IN ('BUSINESS', 'PRIVATE')", name="ck_users_account_type"),
        CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'CONTACT_VERIFIED', 'BUSINESS_VERIFIED')",
            name="ck_users_verification_status",
        ),
        CheckConstraint(
            "trust_tier IN ('NEW', 'STANDARD', 'TRUSTED', 'VERIFIED_PARTNER', 'RESTRICTED')",
            name="ck_users_trust_tier",
        ),
        CheckConstraint("trust_score BETWEEN 0 AND 100", name="ck_users_trust_score"),
        CheckConstraint("service_radius_km BETWEEN 1 AND 500", name="ck_users_service_radius_km"),
        Index(
            "uq_users_nip",
            "nip",
            unique=True,
            postgresql_where=text("nip IS NOT NULL"),
            sqlite_where=text("nip IS NOT NULL"),
        ),
        Index("idx_users_account_verif", "account_type", "verification_status"),
        Index("idx_users_trust", "trust_tier", "trust_score"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default=UserRole.USER.value)
    account_type: Mapped[str] = mapped_column(
        String(16), nullable=False, default=AccountType.PRIVATE.value
    )
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    company_name: Mapped[str | None] = mapped_column(String(180), nullable=True, default=None)
    nip: Mapped[str | None] = mapped_column(String(10), nullable=True, default=None)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    bio: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    avatar_media_id: Mapped[str | None] = mapped_column(
        UUIDType,
        ForeignKey("media_assets.id", ondelete="SET NULL", use_alter=True, name="fk_users_avatar"),
        nullable=True,
        default=None,
    )
    city: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    postal_code: Mapped[str | None] = mapped_column(String(16), nullable=True, default=None)
    location_lat: Mapped[float | None] = mapped_column(
        Double, nullable=True, default=settings.default_lat
    )
    location_lng: Mapped[float | None] = mapped_column(
        Double, nullable=True, default=settings.default_lng
    )
    service_radius_km: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=50)
    supports_shipping: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default=VerificationStatus.UNVERIFIED.value
    )
    verified_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True, default=None)
    trust_score: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=INITIAL_TRUST_SCORE
    )
    trust_tier: Mapped[str] = mapped_column(String(24), nullable=False, default=TrustTier.NEW.value)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
    last_active_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    __table_args__ = (
        Index("idx_refresh_tokens_user", "user_id"),
        Index("idx_refresh_tokens_family", "family_id"),
        Index("idx_refresh_tokens_expires", "expires_at"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    family_id: Mapped[str] = mapped_column(String(36), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True, default=None)
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())


class Capability(Base):
    __tablename__ = "capabilities"
    __table_args__ = (
        CheckConstraint(
            "category IN ('REGENERATION', 'DIAGNOSTICS', 'MECHANICS', "
            "'ELECTRONICS', 'LOGISTICS', 'MACHINING')",
            name="ck_capabilities_category",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class UserCapability(Base):
    __tablename__ = "user_capabilities"
    __table_args__ = (
        CheckConstraint(
            "proficiency_level BETWEEN 1 AND 5", name="ck_user_capabilities_proficiency"
        ),
    )

    user_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    capability_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("capabilities.id", ondelete="CASCADE"), primary_key=True
    )
    proficiency_level: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=3)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class UserBrandSpecialization(Base):
    __tablename__ = "user_brand_specializations"

    user_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    vehicle_make_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("vehicle_makes.id", ondelete="CASCADE"), primary_key=True
    )


_BUSINESS_SEGMENT_SQL = ", ".join(f"'{seg.value}'" for seg in BusinessSegment)
_PART_SPECIALIZATION_SQL = ", ".join(f"'{cat.value}'" for cat in SPECIALIZABLE_PART_CATEGORIES)
_FUEL_TYPE_SQL = ", ".join(f"'{ft.value}'" for ft in FuelType)


class UserBusinessSegment(Base):
    __tablename__ = "user_business_segments"
    __table_args__ = (
        CheckConstraint(
            f"segment IN ({_BUSINESS_SEGMENT_SQL})",
            name="ck_user_business_segments_segment",
        ),
    )

    user_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    segment: Mapped[str] = mapped_column(String(32), primary_key=True)


class UserPartSpecialization(Base):
    __tablename__ = "user_part_specializations"
    __table_args__ = (
        CheckConstraint(
            f"part_category IN ({_PART_SPECIALIZATION_SQL})",
            name="ck_user_part_specializations_category",
        ),
    )

    user_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    part_category: Mapped[str] = mapped_column(String(32), primary_key=True)


class UserVehicle(Base):
    __tablename__ = "user_vehicles"
    __table_args__ = (
        CheckConstraint("year BETWEEN 1950 AND 2100", name="ck_user_vehicles_year"),
        CheckConstraint(
            f"fuel_type IS NULL OR fuel_type IN ({_FUEL_TYPE_SQL})",
            name="ck_user_vehicles_fuel_type",
        ),
        Index("idx_user_vehicles_user", "user_id", "is_primary"),
    )

    id: Mapped[int] = mapped_column(PKType, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        PKType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    vehicle_make_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("vehicle_makes.id", ondelete="RESTRICT"), nullable=False
    )
    model_name: Mapped[str] = mapped_column(String(80), nullable=False)
    year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    engine_spec: Mapped[str | None] = mapped_column(String(80), nullable=True, default=None)
    fuel_type: Mapped[str | None] = mapped_column(String(24), nullable=True, default=None)
    vin: Mapped[str | None] = mapped_column(String(17), nullable=True, default=None)
    nickname: Mapped[str | None] = mapped_column(String(60), nullable=True, default=None)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
