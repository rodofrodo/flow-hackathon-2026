from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, model_validator


# --- AUTH & USER ---
class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=6)
    name: str | None = None
    community: str
    is_producer: bool = False
    skill_ids: list[int] = Field(default_factory=list)


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: int


class UserResponse(BaseModel):
    id: int
    email: str
    name: str | None
    community: str
    is_producer: bool

    class Config:
        from_attributes = True


# --- SKILLS ---
class CatalogItemResponse(BaseModel):
    id: int
    name: str
    kind: str

    class Config:
        from_attributes = True


class UpdateSkillsRequest(BaseModel):
    item_ids: list[int] = Field(default_factory=list)


# --- LISTINGS ---
class ListingItemInput(BaseModel):
    item_id: int
    side: Literal["OFFER", "WANT"]


class ListingCreateRequest(BaseModel):
    title: str = Field(min_length=1)
    description: str = ""
    time_mode: Literal["FLEXIBLE", "STRICT"] = "FLEXIBLE"
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    items: list[ListingItemInput] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_strict_dates(self):
        if self.time_mode == "STRICT":
            if self.starts_at is None or self.ends_at is None:
                raise ValueError(
                    "Dla time_mode='STRICT' pola starts_at i ends_at są wymagane."
                )
            if self.ends_at <= self.starts_at:
                raise ValueError("ends_at musi być późniejsze niż starts_at.")
        elif self.starts_at is not None and self.ends_at is not None:
            if self.ends_at <= self.starts_at:
                raise ValueError("ends_at musi być późniejsze niż starts_at.")
        return self


class ListingResponse(BaseModel):
    id: int
    user_id: int
    title: str
    description: str
    time_mode: str
    starts_at: datetime | None
    ends_at: datetime | None
    active: bool

    class Config:
        from_attributes = True


# --- ADMIN BOOSTS ---
class BoostCreateRequest(BaseModel):
    item_id: int
    sponsor_name: str = Field(min_length=1)
    multiplier: float = Field(gt=0)
    starts_at: datetime
    ends_at: datetime

    @model_validator(mode="after")
    def validate_dates(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at musi być późniejsze niż starts_at.")
        return self


class BoostResponse(BaseModel):
    id: int
    item_id: int
    sponsor_name: str
    multiplier: float
    starts_at: datetime
    ends_at: datetime

    class Config:
        from_attributes = True