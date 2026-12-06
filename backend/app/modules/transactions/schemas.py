from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.core.enums import (
    AccountType,
    CashPayer,
    MessageType,
    ProposalAction,
    ProposalStatus,
    SettlementMode,
    TrustTier,
    VerificationStatus,
)


class ProposalCreateRequest(BaseModel):
    offered_listing_id: int | None = Field(default=None, ge=1)
    offered_capability_id: int | None = Field(default=None, ge=1)
    offered_summary: str = Field(default="", max_length=300)
    settlement_mode: SettlementMode = SettlementMode.BARTER_WITH_CASH
    cash_adjustment_grosze: int = Field(default=0, ge=0, le=2_147_483_647)
    cash_payer: CashPayer = CashPayer.NONE
    initial_message: str = Field(default="", max_length=2000)

    @model_validator(mode="after")
    def validate_proposal_payload(self):
        self.offered_summary = self.offered_summary.strip()
        self.initial_message = self.initial_message.strip()
        is_cash_only = self.settlement_mode == SettlementMode.CASH_ONLY
        if (
            not is_cash_only
            and self.offered_listing_id is None
            and self.offered_capability_id is None
            and not self.offered_summary
        ):
            raise ValueError(
                "Podaj oferowane ogłoszenie, specjalizację warsztatową lub opis propozycji."
            )
        if self.cash_adjustment_grosze == 0:
            if is_cash_only:
                raise ValueError("Tryb CASH_ONLY wymaga podania kwoty zakupu w PLN > 0.")
            if self.cash_payer != CashPayer.NONE:
                raise ValueError("Dla zerowej dopłaty pole cash_payer musi mieć wartość NONE.")
        if self.cash_adjustment_grosze > 0:
            if self.settlement_mode == SettlementMode.BARTER_ONLY:
                raise ValueError("Tryb BARTER_ONLY nie dopuszcza dopłaty > 0.")
            if self.cash_payer == CashPayer.NONE:
                raise ValueError(
                    "Dla dopłaty > 0 wskaż stronę dopłacającą (PROPOSER lub LISTING_AUTHOR)."
                )
        return self


class ProposalUpdateRequest(BaseModel):
    offered_listing_id: int | None = Field(default=None, ge=1)
    offered_capability_id: int | None = Field(default=None, ge=1)
    offered_summary: str | None = Field(default=None, max_length=300)
    settlement_mode: SettlementMode | None = None
    cash_adjustment_grosze: int | None = Field(default=None, ge=0, le=2_147_483_647)
    cash_payer: CashPayer | None = None


class ProposalMessageCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=2000)

    @model_validator(mode="after")
    def strip_body(self):
        self.body = self.body.strip()
        if not self.body:
            raise ValueError("Treść wiadomości nie może być pusta.")
        return self


class ProposalRespondRequest(BaseModel):
    action: ProposalAction
    reason: str = Field(default="", max_length=500)


class AdminDisputeResolveRequest(BaseModel):
    resolution_status: Literal["CANCELLED", "COMPLETED"] = "CANCELLED"
    fault_user_id: int | None = Field(default=None, ge=1)
    resolution_note: str = Field(default="", max_length=500)


class ProposalPartySummary(BaseModel):
    id: int
    account_type: AccountType
    display_name: str
    company_name: str | None = None
    avatar_media_id: str | None = None
    verification_status: VerificationStatus
    trust_score: int
    trust_tier: TrustTier


class ProposalListingSummary(BaseModel):
    id: int
    title: str
    listing_type: str
    part_category: str
    settlement_mode: SettlementMode
    estimated_value_grosze: int
    oem_normalized: str | None = None
    city: str


class ProposalMessageResponse(BaseModel):
    id: int
    proposal_id: int
    sender_id: int
    message_type: MessageType
    body: str
    metadata: dict = Field(default_factory=dict)
    created_at: datetime


class ProposalResponse(BaseModel):
    id: int
    listing_id: int
    listing: ProposalListingSummary
    proposer_id: int
    proposer: ProposalPartySummary
    listing_author: ProposalPartySummary
    offered_listing_id: int | None = None
    offered_listing: ProposalListingSummary | None = None
    offered_capability_id: int | None = None
    offered_capability_code: str | None = None
    offered_summary: str
    settlement_mode: SettlementMode
    cash_adjustment_grosze: int
    cash_payer: CashPayer
    computed_match_score: int
    score_breakdown_snapshot: dict
    status: ProposalStatus
    accepted_at: datetime | None = None
    disputed_at: datetime | None = None
    fault_user_id: int | None = None
    proposer_confirmed_at: datetime | None = None
    author_confirmed_at: datetime | None = None
    completed_at: datetime | None = None
    my_review_submitted: bool = False
    messages: list[ProposalMessageResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
