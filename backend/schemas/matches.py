from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

from core.config import settings
from schemas.common import ScoreBreakdownResponse


class MatchOfferedItemInput(BaseModel):
    catalog_item_id: int
    quantity: float = Field(default=1.0, gt=0)


class MatchProposeRequest(BaseModel):
    offered_items: list[MatchOfferedItemInput] = Field(default_factory=list)
    note: str = Field(default="", max_length=settings.max_note_length)


class MatchUpdateRequest(BaseModel):
    offered_items: list[MatchOfferedItemInput] | None = None
    note: str | None = Field(default=None, max_length=settings.max_note_length)


class MatchMessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=settings.max_message_length)


class MatchRespondRequest(BaseModel):
    action: Literal["ACCEPT", "REJECT", "COMPLETE", "REPLY"]
    message: str = Field(default="", max_length=settings.max_message_length)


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
    status: str
    created_at: datetime
    updated_at: datetime | None = None
    xp_awarded: int = 0
