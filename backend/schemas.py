from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator


# --- SHARED ---
class LocationPayload(BaseModel):
    label: str = "Gliwice"
    lat: float = 50.2945
    lng: float = 18.6714
    source: str | None = None


# --- AUTH & USER ---
class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=6)
    name: str | None = None
    full_name: str | None = None
    username: str | None = None
    community: str | None = None
    location: LocationPayload | None = None
    is_producer: bool = False
    skill_ids: list[int] = Field(default_factory=list)


class LoginRequest(BaseModel):
    email: str | None = None
    username: str | None = None
    password: str

    @model_validator(mode="after")
    def validate_identifier(self):
        if not (self.email and self.email.strip()) and not (
            self.username and self.username.strip()
        ):
            raise ValueError("Podaj e-mail lub nazwę użytkownika.")
        return self


class UserUpdateRequest(BaseModel):
    name: str | None = None
    username: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    location: LocationPayload | None = None


class UserResponse(BaseModel):
    id: int
    email: str
    name: str | None
    username: str | None = None
    bio: str = ""
    avatar_url: str = ""
    community: str
    is_producer: bool
    location: LocationPayload
    reputation_score: float = 5.0
    xp: int = 0
    points: int = 0
    level: int = 1
    level_xp_start: int = 0
    next_level_xp: int = 100
    xp_in_level: int = 0
    xp_needed_for_next: int = 100
    level_progress_percent: int = 0


class AuthResponse(UserResponse):
    access_token: str
    token_type: str = "bearer"
    user_id: int


# --- CATALOG & SKILLS ---
class CatalogItemResponse(BaseModel):
    id: int
    name: str
    kind: str
    type: str
    defaultUnit: str
    base_market_points: int


class UserSkillResponse(BaseModel):
    catalog_item_id: int
    name: str
    kind: str
    type: str
    defaultUnit: str
    base_market_points: int
    proficiency_level: int
    is_active: bool


class UserSkillInput(BaseModel):
    catalog_item_id: int
    proficiency_level: int = Field(default=3, ge=1, le=5)
    is_active: bool = True


class UpdateSkillsRequest(BaseModel):
    skills: list[UserSkillInput] | None = None
    item_ids: list[int] | None = None


# --- LISTINGS ---
class ListingItemInput(BaseModel):
    item_id: int | None = None
    catalog_item_id: int | None = None
    side: Literal["OFFER", "WANT"] | None = None
    direction: Literal["OFFERING", "WANTING"] | None = None
    quantity: float = Field(default=1.0, gt=0)
    unit: str | None = None
    weight: float = Field(default=1.0, gt=0)

    @model_validator(mode="after")
    def normalize_fields(self):
        resolved_id = self.catalog_item_id if self.catalog_item_id is not None else self.item_id
        if resolved_id is None:
            raise ValueError("Wymagane jest pole catalog_item_id lub item_id.")
        self.catalog_item_id = resolved_id
        self.item_id = resolved_id

        if self.side is None:
            if self.direction == "OFFERING":
                self.side = "OFFER"
            elif self.direction == "WANTING":
                self.side = "WANT"
            else:
                raise ValueError("Wymagane jest pole side (OFFER/WANT) lub direction.")
        return self


class ListingCreateRequest(BaseModel):
    title: str = Field(min_length=1)
    description: str = ""
    pillar: Literal["przedmioty", "uslugi", "spolecznosc"] = "przedmioty"
    status: Literal["ACTIVE", "PAUSED", "CLOSED"] = "ACTIVE"
    time_mode: Literal["FLEXIBLE", "STRICT"] | None = None
    availability_mode: Literal["FLEXIBLE", "STRICT"] | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    available_from: datetime | None = None
    available_until: datetime | None = None
    location: LocationPayload | None = None
    items: list[ListingItemInput] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_strict_dates(self):
        mode = self.availability_mode or self.time_mode or "FLEXIBLE"
        self.time_mode = mode
        self.availability_mode = mode

        start = self.available_from or self.starts_at
        end = self.available_until or self.ends_at
        self.starts_at = start
        self.ends_at = end

        if mode == "STRICT":
            if start is None or end is None:
                raise ValueError(
                    "Dla trybu STRICT pola available_from/starts_at i available_until/ends_at są wymagane."
                )
            if end <= start:
                raise ValueError("Koniec okna czasowego musi być późniejszy niż początek.")
        elif start is not None and end is not None and end <= start:
            raise ValueError("Koniec okna czasowego musi być późniejszy niż początek.")
        return self


class ListingUpdateRequest(BaseModel):
    title: str | None = None
    description: str | None = None
    pillar: Literal["przedmioty", "uslugi", "spolecznosc"] | None = None
    status: Literal["ACTIVE", "PAUSED", "CLOSED"] | None = None
    time_mode: Literal["FLEXIBLE", "STRICT"] | None = None
    availability_mode: Literal["FLEXIBLE", "STRICT"] | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    available_from: datetime | None = None
    available_until: datetime | None = None
    location: LocationPayload | None = None
    items: list[ListingItemInput] | None = None


class ListingAuthorResponse(BaseModel):
    id: int
    name: str
    reputation_score: float
    distance_km: float
    level: int = 1
    xp: int = 0


class ListingItemOutput(BaseModel):
    id: int
    name: str
    quantity: str
    quantity_value: float
    unit: str
    type: str
    weight: float = 1.0


class PartnerBoostResponse(BaseModel):
    is_sponsored: bool
    sponsor_name: str
    point_multiplier: float
    label: str


class ScoreBreakdownResponse(BaseModel):
    items_points: int
    passive_skills_points: int
    sponsor_bonus: int
    time_factor: float
    geo_factor: float
    matched_skills: list[str]


class ListingFeedResponse(BaseModel):
    id: int
    user_id: int
    title: str
    description: str
    pillar: str
    status: str
    location: LocationPayload
    author: ListingAuthorResponse
    availability_mode: str
    time_mode: str
    available_from: str | None
    available_until: str | None
    available_from_iso: datetime | None
    available_until_iso: datetime | None
    starts_at: datetime | None
    ends_at: datetime | None
    active: bool
    offering: list[ListingItemOutput]
    wanting: list[ListingItemOutput]
    partner_boost: PartnerBoostResponse | None
    match_score: int
    score_breakdown: ScoreBreakdownResponse
    xp_awarded: int = 0


# --- MATCHES ---
class MatchOfferedItemInput(BaseModel):
    catalog_item_id: int
    quantity: float = Field(default=1.0, gt=0)


class MatchProposeRequest(BaseModel):
    offered_items: list[MatchOfferedItemInput] = Field(default_factory=list)
    note: str = ""


class MatchUpdateRequest(BaseModel):
    offered_items: list[MatchOfferedItemInput] | None = None
    note: str | None = None


class MatchMessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)


class MatchRespondRequest(BaseModel):
    action: Literal["ACCEPT", "REJECT", "COMPLETE", "REPLY"]
    message: str = ""


class MatchOfferedItemOutput(BaseModel):
    catalog_item_id: int
    name: str
    quantity: float
    unit: str


class AutoIncludedSkillOutput(BaseModel):
    catalog_item_id: int
    name: str
    proficiency_level: int
    points: int


class MatchMessageOutput(BaseModel):
    id: int
    sender: str
    sender_name: str
    text: str
    created_at: datetime


class MatchResponse(BaseModel):
    id: int
    listing_id: int
    listing_title: str
    author_name: str
    candidate_user_id: int
    candidate_name: str
    candidate_reputation: float
    candidate_distance_km: float
    candidate_level: int = 1
    offered_items: list[MatchOfferedItemOutput]
    auto_included_skills: list[AutoIncludedSkillOutput]
    note: str
    messages: list[MatchMessageOutput] = Field(default_factory=list)
    match_score: int
    score_breakdown: ScoreBreakdownResponse
    xp_awarded: int = 0
    status: str
    created_at: datetime
    updated_at: datetime | None = None
    xp_awarded: int = 0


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
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_id: int
    sponsor_name: str
    multiplier: float
    starts_at: datetime
    ends_at: datetime
