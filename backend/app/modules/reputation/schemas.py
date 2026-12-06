from datetime import datetime

from pydantic import BaseModel, Field

from app.core.enums import AccountType, TrustTier, VerificationStatus


class ReviewCreateRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    condition_as_described: bool | None = None
    timeliness_ok: bool | None = None
    comment: str = Field(default="", max_length=600)


class ReviewerSummary(BaseModel):
    id: int
    account_type: AccountType
    display_name: str
    company_name: str | None = None


class ReviewResponse(BaseModel):
    id: int
    proposal_id: int
    reviewer_id: int
    reviewee_id: int
    reviewer: ReviewerSummary
    rating: int
    condition_as_described: bool | None = None
    timeliness_ok: bool | None = None
    comment: str = ""
    created_at: datetime


class TrustBreakdownResponse(BaseModel):
    verification_points: int
    rating_points: int
    experience_points: int
    activity_reliability_points: int
    penalty_points: int
    unique_counterparties: int
    unique_reviewers: int
    average_rating: float | None = None
    open_disputes: int


class TrustEventResponse(BaseModel):
    id: int
    event_type: str
    ref_id: int | None = None
    score_after: int
    tier_after: TrustTier
    details: dict
    created_at: datetime


class MyTrustSummaryResponse(BaseModel):
    user_id: int
    verification_status: VerificationStatus
    trust_score: int
    trust_tier: TrustTier
    breakdown: TrustBreakdownResponse
    recent_events: list[TrustEventResponse] = Field(default_factory=list)
