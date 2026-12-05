from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, model_validator

from schemas.common import LocationPayload, PartnerBoostResponse, ScoreBreakdownResponse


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
