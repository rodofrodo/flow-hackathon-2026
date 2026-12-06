from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.core.enums import AccountType, TrustTier, UserRole, VerificationStatus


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
    city: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=16)
    location_lat: float | None = Field(default=None, ge=-90, le=90)
    location_lng: float | None = Field(default=None, ge=-180, le=180)
    service_radius_km: int | None = Field(default=None, ge=1, le=500)
    supports_shipping: bool | None = None

    @model_validator(mode="after")
    def validate_non_empty_display_name(self):
        if self.display_name is not None:
            self.display_name = self.display_name.strip()
            if len(self.display_name) < 2:
                raise ValueError("Nazwa wyświetlana musi mieć co najmniej 2 znaki.")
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
