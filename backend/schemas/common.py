from pydantic import BaseModel

from core.config import settings


class LocationPayload(BaseModel):
    label: str = settings.default_location_label
    lat: float = settings.default_location_lat
    lng: float = settings.default_location_lng
    source: str | None = None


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


class StatusResponse(BaseModel):
    status: str


class DeletedResponse(BaseModel):
    status: str
    id: int
