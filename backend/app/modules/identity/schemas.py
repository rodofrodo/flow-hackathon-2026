import re
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.core.enums import (
    SPECIALIZABLE_PART_CATEGORIES,
    AccountType,
    BusinessSegment,
    CapabilityCategory,
    FuelType,
    PartCategory,
    TrustTier,
    UserRole,
    VerificationStatus,
)

_VIN_RE = re.compile(r"^[A-HJ-NPR-Z0-9]{17}$")
_SPECIALIZABLE_SET = frozenset(SPECIALIZABLE_PART_CATEGORIES)


def _normalize_optional_vin(raw_vin: str | None) -> str | None:
    if raw_vin is None:
        return None
    cleaned = re.sub(r"[\s-]+", "", raw_vin.upper())
    if not cleaned:
        return None
    if not _VIN_RE.match(cleaned):
        raise ValueError("Numer VIN musi składać się z 17 znaków (bez liter I, O, Q).")
    return cleaned


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    account_type: AccountType = AccountType.PRIVATE
    display_name: str = Field(min_length=2, max_length=120)
    company_name: str | None = Field(default=None, max_length=180)
    nip: str | None = Field(default=None, max_length=20)
    phone: str | None = Field(default=None, max_length=32)
    city: str = Field(default="", max_length=100)
    postal_code: str | None = Field(default=None, max_length=16)
    location_lat: float | None = Field(default=None, ge=-90, le=90)
    location_lng: float | None = Field(default=None, ge=-180, le=180)
    service_radius_km: int = Field(default=50, ge=1, le=500)
    supports_shipping: bool = True

    @model_validator(mode="after")
    def validate_business_fields(self):
        self.display_name = self.display_name.strip()
        if not self.display_name:
            raise ValueError("Nazwa wyświetlana nie może być pusta.")
        if self.company_name is not None:
            self.company_name = self.company_name.strip() or None
        if self.account_type == AccountType.BUSINESS and not self.company_name:
            raise ValueError(
                "Dla konta firmowego (BUSINESS) wymagana jest nazwa firmy lub warsztatu."
            )
        if self.nip is not None:
            self.nip = self.nip.strip() or None
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserUpdateRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=2, max_length=120)
    company_name: str | None = Field(default=None, max_length=180)
    nip: str | None = Field(default=None, max_length=20)
    phone: str | None = Field(default=None, max_length=32)
    bio: str | None = Field(default=None, max_length=500)
    avatar_media_id: str | None = Field(default=None, max_length=36)
    city: str | None = Field(default=None, min_length=1, max_length=100)
    postal_code: str | None = Field(default=None, max_length=16)
    location_lat: float | None = Field(default=None, ge=-90, le=90)
    location_lng: float | None = Field(default=None, ge=-180, le=180)
    service_radius_km: int | None = Field(default=None, ge=1, le=500)
    supports_shipping: bool | None = None

    @model_validator(mode="after")
    def validate_non_empty_strings(self):
        if self.display_name is not None:
            self.display_name = self.display_name.strip()
            if len(self.display_name) < 2:
                raise ValueError("Nazwa wyświetlana musi mieć co najmniej 2 znaki.")
        if self.city is not None:
            self.city = self.city.strip()
            if not self.city:
                raise ValueError("Miejscowość nie może być pusta.")
        return self


class UserResponse(BaseModel):
    id: int
    email: EmailStr
    role: UserRole
    account_type: AccountType
    display_name: str
    company_name: str | None = None
    nip: str | None = None
    phone: str | None = None
    bio: str = ""
    avatar_media_id: str | None = None
    city: str = ""
    postal_code: str | None = None
    location_lat: float | None = None
    location_lng: float | None = None
    service_radius_km: int
    supports_shipping: bool
    verification_status: VerificationStatus
    verified_at: datetime | None = None
    trust_score: int
    trust_tier: TrustTier
    is_active: bool
    created_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class AdminVerificationUpdateRequest(BaseModel):
    verification_status: VerificationStatus


class CapabilityResponse(BaseModel):
    id: int
    code: str
    category: CapabilityCategory
    is_active: bool


class UserCapabilityItemRequest(BaseModel):
    capability_id: int = Field(ge=1)
    proficiency_level: int = Field(default=3, ge=1, le=5)
    is_active: bool = True


class UserCapabilitiesUpdateRequest(BaseModel):
    business_segments: list[BusinessSegment] = Field(default_factory=list)
    part_specializations: list[PartCategory] = Field(default_factory=list)
    capabilities: list[UserCapabilityItemRequest] = Field(default_factory=list)
    vehicle_make_ids: list[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_part_specializations(self):
        invalid = [cat for cat in self.part_specializations if cat not in _SPECIALIZABLE_SET]
        if invalid:
            raise ValueError(
                "Specjalizacja części może dotyczyć wyłącznie konkretnych kategorii podzespołów "
                "(bez kategorii usługowych i ogólnych)."
            )
        return self


class UserCapabilityItemResponse(BaseModel):
    capability_id: int
    code: str
    category: CapabilityCategory
    proficiency_level: int
    is_active: bool


class BrandSpecializationResponse(BaseModel):
    vehicle_make_id: int
    code: str
    name: str


class UserCapabilitiesResponse(BaseModel):
    business_segments: list[BusinessSegment] = Field(default_factory=list)
    part_specializations: list[PartCategory] = Field(default_factory=list)
    capabilities: list[UserCapabilityItemResponse]
    brand_specializations: list[BrandSpecializationResponse]


class UserVehicleMakeSummary(BaseModel):
    id: int
    code: str
    name: str


class UserVehicleCreateRequest(BaseModel):
    vehicle_make_id: int = Field(ge=1)
    model_name: str = Field(min_length=1, max_length=80)
    year: int = Field(ge=1950, le=2100)
    engine_spec: str | None = Field(default=None, max_length=80)
    fuel_type: FuelType | None = None
    vin: str | None = Field(default=None, max_length=32)
    nickname: str | None = Field(default=None, max_length=60)
    is_primary: bool = False

    @model_validator(mode="after")
    def normalize_fields(self):
        self.model_name = self.model_name.strip()
        if not self.model_name:
            raise ValueError("Podaj model pojazdu.")
        if self.engine_spec is not None:
            self.engine_spec = self.engine_spec.strip() or None
        if self.nickname is not None:
            self.nickname = self.nickname.strip() or None
        self.vin = _normalize_optional_vin(self.vin)
        return self


class UserVehicleUpdateRequest(BaseModel):
    vehicle_make_id: int | None = Field(default=None, ge=1)
    model_name: str | None = Field(default=None, min_length=1, max_length=80)
    year: int | None = Field(default=None, ge=1950, le=2100)
    engine_spec: str | None = Field(default=None, max_length=80)
    fuel_type: FuelType | None = None
    vin: str | None = Field(default=None, max_length=32)
    nickname: str | None = Field(default=None, max_length=60)
    is_primary: bool | None = None

    @model_validator(mode="after")
    def normalize_fields(self):
        if self.model_name is not None:
            self.model_name = self.model_name.strip()
            if not self.model_name:
                raise ValueError("Model pojazdu nie może być pusty.")
        if self.engine_spec is not None:
            self.engine_spec = self.engine_spec.strip() or None
        if self.nickname is not None:
            self.nickname = self.nickname.strip() or None
        if self.vin is not None:
            self.vin = _normalize_optional_vin(self.vin)
        return self


class UserVehicleResponse(BaseModel):
    id: int
    vehicle_make: UserVehicleMakeSummary
    model_name: str
    year: int
    engine_spec: str | None = None
    fuel_type: FuelType | None = None
    vin: str | None = None
    nickname: str | None = None
    is_primary: bool
    created_at: datetime
    updated_at: datetime


class PublicUserVehicleResponse(BaseModel):
    id: int
    vehicle_make: UserVehicleMakeSummary
    model_name: str
    year: int
    engine_spec: str | None = None
    fuel_type: FuelType | None = None
    is_primary: bool


class PublicUserProfileResponse(BaseModel):
    id: int
    account_type: AccountType
    display_name: str
    company_name: str | None = None
    nip: str | None = None
    bio: str = ""
    avatar_media_id: str | None = None
    city: str = ""
    service_radius_km: int
    supports_shipping: bool
    verification_status: VerificationStatus
    verified_at: datetime | None = None
    trust_score: int
    trust_tier: TrustTier
    business_segments: list[BusinessSegment] = Field(default_factory=list)
    part_specializations: list[PartCategory] = Field(default_factory=list)
    capabilities: list[UserCapabilityItemResponse]
    brand_specializations: list[BrandSpecializationResponse]
    vehicles: list[PublicUserVehicleResponse] = Field(default_factory=list)
    active_listings_count: int = 0
    completed_deals_count: int = 0
    reviews_count: int = 0
    average_rating: float | None = None
    created_at: datetime
