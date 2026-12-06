from pydantic import BaseModel, Field

from app.core.enums import CashPayer
from app.core.pagination import PaginatedResponse
from app.modules.listings.schemas import ListingResponse


class ScoreBreakdown(BaseModel):
    oem_and_wants_score: int = Field(ge=0, le=45)
    symmetry_score: int = Field(ge=0, le=20)
    value_balance_score: int = Field(ge=0, le=15)
    logistics_urgency_score: int = Field(ge=0, le=15)
    trust_score_component: int = Field(ge=0, le=5)
    matched_own_listing_id: int | None = None
    reasons: list[str] = Field(default_factory=list)


class ListingMatchEvaluation(BaseModel):
    match_score: int = Field(ge=0, le=100)
    estimated_cash_delta_grosze: int | None = None
    cash_payer_hint: CashPayer = CashPayer.NONE
    distance_km: float | None = None
    score_breakdown: ScoreBreakdown


class ListingFeedItem(ListingResponse):
    match_score: int | None = None
    estimated_cash_delta_grosze: int | None = None
    cash_payer_hint: CashPayer = CashPayer.NONE
    distance_km: float | None = None
    score_breakdown: ScoreBreakdown | None = None


class ListingFeedResponse(PaginatedResponse[ListingFeedItem]):
    pass
