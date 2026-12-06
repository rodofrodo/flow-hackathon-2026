from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from app.core.enums import (
    AccountType,
    FulfillmentMode,
    ListingStatus,
    ListingType,
    OemRefType,
    PartCategory,
    PartCondition,
    SettlementMode,
    TrustTier,
    UrgencyMode,
    VerificationStatus,
    WantType,
)
from app.core.geo import normalize_oem
from app.core.time import to_utc, utcnow
from app.modules.media.schemas import MediaAssetResponse


class PartCoreChecklist(BaseModel):
    model_config = ConfigDict(extra="forbid")

    housing_intact: bool = True
    is_complete: bool = True
    shaft_or_rotor_free: bool | None = None
    removed_from_running_vehicle: bool | None = None
    oil_or_water_contamination: bool | None = None
    condition_notes: str | None = Field(default=None, max_length=500)


class PartWorkingChecklist(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tested_on_bench: bool = False
    warranty_days: int | None = Field(default=None, ge=0, le=730)
    original_packaging: bool = False
    minor_cosmetic_wear: bool = False
    condition_notes: str | None = Field(default=None, max_length=500)


class ServiceChecklist(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service_type: str | None = Field(default=None, max_length=64)
    provides_invoice: bool = True
    mobile_service: bool = False
    estimated_lead_time_days: int | None = Field(default=None, ge=0, le=90)
    warranty_months: int | None = Field(default=None, ge=0, le=36)


_CHECKLIST_MODELS = {
    ListingType.PART_CORE: PartCoreChecklist,
    ListingType.PART_WORKING: PartWorkingChecklist,
    ListingType.SERVICE: ServiceChecklist,
}

_ALLOWED_CONDITIONS_BY_TYPE = {
    ListingType.PART_CORE: {
        PartCondition.CORE_COMPLETE,
        PartCondition.CORE_DAMAGED_HOUSING,
    },
    ListingType.PART_WORKING: {
        PartCondition.USED_WORKING,
        PartCondition.REMANUFACTURED,
        PartCondition.NEW_DEAD_STOCK,
    },
    ListingType.SERVICE: {
        PartCondition.NOT_APPLICABLE,
    },
}


class VehicleMakeResponse(BaseModel):
    id: int
    code: str
    name: str
    sort_order: int


class ListingOemRefInput(BaseModel):
    oem_number: str = Field(min_length=2, max_length=64)
    ref_type: OemRefType = OemRefType.OEM_ALT


class ListingOemRefResponse(BaseModel):
    id: int
    oem_number: str
    oem_normalized: str
    ref_type: OemRefType


class ListingWantInput(BaseModel):
    want_type: WantType
    part_category: PartCategory | None = None
    capability_id: int | None = Field(default=None, ge=1)
    oem_number: str | None = Field(default=None, max_length=64)
    desired_condition: PartCondition | None = None
    notes: str = Field(default="", max_length=200)
    priority_weight: Decimal = Field(default=Decimal("1.00"), gt=Decimal("0"), le=Decimal("5.00"))

    @model_validator(mode="after")
    def validate_want_payload(self):
        self.notes = self.notes.strip()
        if self.want_type == WantType.PART_CATEGORY and self.part_category is None:
            raise ValueError("Dla oczekiwania PART_CATEGORY wymagane jest pole part_category.")
        if self.want_type == WantType.CAPABILITY and self.capability_id is None:
            raise ValueError("Dla oczekiwania CAPABILITY wymagane jest pole capability_id.")
        if self.want_type == WantType.OEM:
            norm = normalize_oem(self.oem_number)
            if not norm:
                raise ValueError("Dla oczekiwania OEM wymagany jest poprawny numer oem_number.")
            self.oem_number = norm
        return self


class ListingWantResponse(BaseModel):
    id: int
    want_type: WantType
    part_category: PartCategory | None = None
    capability_id: int | None = None
    capability_code: str | None = None
    oem_normalized: str | None = None
    desired_condition: PartCondition | None = None
    notes: str = ""
    priority_weight: float


class ListingAuthorSummary(BaseModel):
    id: int
    account_type: AccountType
    display_name: str
    company_name: str | None = None
    avatar_media_id: str | None = None
    city: str = ""
    verification_status: VerificationStatus
    trust_score: int
    trust_tier: TrustTier


def _validate_checklist_for_type(listing_type: ListingType, raw_checklist: dict) -> dict:
    model_cls = _CHECKLIST_MODELS[listing_type]
    try:
        validated = model_cls.model_validate(raw_checklist)
    except ValidationError as exc:
        parts = [
            f"{'.'.join(str(p) for p in err.get('loc', ()))}: {err.get('msg', 'błędna wartość')}"
            for err in exc.errors()
        ]
        summary = "; ".join(parts[:3]) if parts else "błędne pola checklisty"
        raise ValueError(
            f"Niepoprawna checklista stanu dla {listing_type.value}: {summary}"
        ) from exc
    return validated.model_dump()


def _validate_listing_invariants(
    *,
    listing_type: ListingType,
    part_category: PartCategory,
    condition: PartCondition,
    settlement_mode: SettlementMode,
    max_cash_adjustment_grosze: int | None,
    year_from: int | None,
    year_to: int | None,
    urgency_mode: UrgencyMode,
    available_from: datetime | None,
    available_until: datetime | None,
    condition_checklist: dict,
    status: ListingStatus,
) -> dict:
    if listing_type == ListingType.SERVICE and part_category != PartCategory.WORKSHOP_SERVICE:
        raise ValueError("Dla ogłoszenia typu SERVICE wymagana jest kategoria WORKSHOP_SERVICE.")
    if listing_type != ListingType.SERVICE and part_category == PartCategory.WORKSHOP_SERVICE:
        raise ValueError(
            "Kategoria WORKSHOP_SERVICE dotyczy wyłącznie ogłoszeń usługowych (SERVICE)."
        )
    if condition not in _ALLOWED_CONDITIONS_BY_TYPE[listing_type]:
        raise ValueError(
            f"Stan {condition.value} nie pasuje do typu ogłoszenia {listing_type.value}."
        )
    if year_from is not None and year_to is not None and year_to < year_from:
        raise ValueError("Rok końca produkcji (year_to) nie może być mniejszy niż year_from.")
    if settlement_mode != SettlementMode.BARTER_WITH_CASH and (max_cash_adjustment_grosze or 0) > 0:
        raise ValueError(
            f"Tryb {settlement_mode.value} nie dopuszcza dopłaty max_cash_adjustment_grosze > 0."
        )

    from_utc = to_utc(available_from)
    until_utc = to_utc(available_until)

    if urgency_mode == UrgencyMode.URGENT:
        if until_utc is None:
            raise ValueError("Tryb pilny (URGENT) wymaga podania terminu available_until.")
        if status == ListingStatus.ACTIVE and until_utc <= utcnow():
            raise ValueError(
                "Dla aktywnego ogłoszenia URGENT termin available_until musi być w przyszłości."
            )

    if from_utc is not None and until_utc is not None and until_utc <= from_utc:
        raise ValueError("Termin available_until musi być późniejszy niż available_from.")

    return _validate_checklist_for_type(listing_type, condition_checklist)


class ListingCreateRequest(BaseModel):
    listing_type: ListingType
    part_category: PartCategory | None = None
    condition: PartCondition
    title: str = Field(min_length=4, max_length=160)
    description: str = Field(default="", max_length=4000)
    status: ListingStatus = ListingStatus.ACTIVE
    settlement_mode: SettlementMode = SettlementMode.BARTER_WITH_CASH
    estimated_value_grosze: int = Field(default=0, ge=0, le=2_147_483_647)
    max_cash_adjustment_grosze: int | None = Field(default=None, ge=0, le=2_147_483_647)
    oem_number: str | None = Field(default=None, max_length=64)
    vehicle_make_id: int | None = Field(default=None, ge=1)
    model_name: str | None = Field(default=None, max_length=80)
    engine_spec: str | None = Field(default=None, max_length=80)
    year_from: int | None = Field(default=None, ge=1950, le=2100)
    year_to: int | None = Field(default=None, ge=1950, le=2100)
    external_vehicle_id: str | None = Field(default=None, max_length=64)
    condition_checklist: dict = Field(default_factory=dict)
    urgency_mode: UrgencyMode = UrgencyMode.FLEXIBLE
    available_from: datetime | None = None
    available_until: datetime | None = None
    fulfillment_mode: FulfillmentMode = FulfillmentMode.BOTH
    city: str | None = Field(default=None, max_length=100)
    location_lat: float | None = Field(default=None, ge=-90, le=90)
    location_lng: float | None = Field(default=None, ge=-180, le=180)
    oem_refs: list[ListingOemRefInput] = Field(default_factory=list, max_length=20)
    wants: list[ListingWantInput] = Field(default_factory=list, max_length=10)
    media_ids: list[str] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def validate_create(self):
        self.title = self.title.strip()
        if len(self.title) < 4:
            raise ValueError("Tytuł ogłoszenia musi mieć co najmniej 4 znaki.")
        if self.status not in (ListingStatus.DRAFT, ListingStatus.ACTIVE):
            raise ValueError(
                "Nowe ogłoszenie można utworzyć wyłącznie ze statusem DRAFT lub ACTIVE."
            )
        if self.part_category is None:
            if self.listing_type == ListingType.SERVICE:
                self.part_category = PartCategory.WORKSHOP_SERVICE
            else:
                raise ValueError("Wybierz kategorię części.")
        self.description = self.description.strip()
        if self.oem_number is not None:
            self.oem_number = self.oem_number.strip() or None
        if self.model_name is not None:
            self.model_name = self.model_name.strip() or None
        if self.engine_spec is not None:
            self.engine_spec = self.engine_spec.strip() or None
        if self.city is not None:
            self.city = self.city.strip() or None

        self.condition_checklist = _validate_listing_invariants(
            listing_type=self.listing_type,
            part_category=self.part_category,
            condition=self.condition,
            settlement_mode=self.settlement_mode,
            max_cash_adjustment_grosze=self.max_cash_adjustment_grosze,
            year_from=self.year_from,
            year_to=self.year_to,
            urgency_mode=self.urgency_mode,
            available_from=self.available_from,
            available_until=self.available_until,
            condition_checklist=self.condition_checklist,
            status=self.status,
        )
        return self


class ListingUpdateRequest(BaseModel):
    listing_type: ListingType | None = None
    part_category: PartCategory | None = None
    condition: PartCondition | None = None
    title: str | None = Field(default=None, min_length=4, max_length=160)
    description: str | None = Field(default=None, max_length=4000)
    status: ListingStatus | None = None
    settlement_mode: SettlementMode | None = None
    estimated_value_grosze: int | None = Field(default=None, ge=0, le=2_147_483_647)
    max_cash_adjustment_grosze: int | None = Field(default=None, ge=0, le=2_147_483_647)
    oem_number: str | None = Field(default=None, max_length=64)
    vehicle_make_id: int | None = Field(default=None, ge=1)
    model_name: str | None = Field(default=None, max_length=80)
    engine_spec: str | None = Field(default=None, max_length=80)
    year_from: int | None = Field(default=None, ge=1950, le=2100)
    year_to: int | None = Field(default=None, ge=1950, le=2100)
    external_vehicle_id: str | None = Field(default=None, max_length=64)
    condition_checklist: dict | None = None
    urgency_mode: UrgencyMode | None = None
    available_from: datetime | None = None
    available_until: datetime | None = None
    fulfillment_mode: FulfillmentMode | None = None
    city: str | None = Field(default=None, max_length=100)
    location_lat: float | None = Field(default=None, ge=-90, le=90)
    location_lng: float | None = Field(default=None, ge=-180, le=180)
    oem_refs: list[ListingOemRefInput] | None = Field(default=None, max_length=20)
    wants: list[ListingWantInput] | None = Field(default=None, max_length=10)
    media_ids: list[str] | None = Field(default=None, max_length=5)


class ListingResponse(BaseModel):
    id: int
    author_id: int
    author: ListingAuthorSummary
    listing_type: ListingType
    part_category: PartCategory
    condition: PartCondition
    title: str
    description: str
    status: ListingStatus
    settlement_mode: SettlementMode
    estimated_value_grosze: int
    max_cash_adjustment_grosze: int | None = None
    oem_number: str | None = None
    oem_normalized: str | None = None
    vehicle_make: VehicleMakeResponse | None = None
    model_name: str | None = None
    engine_spec: str | None = None
    year_from: int | None = None
    year_to: int | None = None
    external_vehicle_id: str | None = None
    condition_checklist: dict
    urgency_mode: UrgencyMode
    available_from: datetime | None = None
    available_until: datetime | None = None
    fulfillment_mode: FulfillmentMode
    city: str
    location_lat: float
    location_lng: float
    oem_refs: list[ListingOemRefResponse] = Field(default_factory=list)
    wants: list[ListingWantResponse] = Field(default_factory=list)
    media: list[MediaAssetResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
