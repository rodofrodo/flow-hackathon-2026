from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import (
    AccountType,
    FulfillmentMode,
    ListingSort,
    ListingType,
    PartCategory,
    PartCondition,
    SettlementMode,
    UrgencyMode,
)
from app.core.pagination import PaginationParams
from app.core.security import get_optional_user
from app.modules.identity.models import User
from app.modules.matching import service
from app.modules.matching.schemas import ListingFeedResponse

router = APIRouter(prefix="/api/v1", tags=["matching"])


@router.get("/listings", response_model=ListingFeedResponse)
def list_listings(
    q: str | None = Query(default=None, max_length=120),
    account_type: AccountType | None = Query(default=None),
    listing_type: ListingType | None = Query(default=None),
    part_category: PartCategory | None = Query(default=None),
    condition: PartCondition | None = Query(default=None),
    settlement_mode: SettlementMode | None = Query(default=None),
    vehicle_make_id: int | None = Query(default=None, ge=1),
    year: int | None = Query(default=None, ge=1950, le=2100),
    urgency_mode: UrgencyMode | None = Query(default=None),
    fulfillment_mode: FulfillmentMode | None = Query(default=None),
    max_distance_km: float | None = Query(default=None, gt=0, le=1000),
    lat: float | None = Query(default=None, ge=-90, le=90),
    lng: float | None = Query(default=None, ge=-180, le=180),
    exclude_mine: bool = Query(default=False),
    sort: ListingSort = Query(default=ListingSort.NEWEST),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return service.search_listings(
        db,
        current_user=current_user,
        q=q,
        account_type=account_type,
        listing_type=listing_type,
        part_category=part_category,
        condition=condition,
        settlement_mode=settlement_mode,
        vehicle_make_id=vehicle_make_id,
        year=year,
        urgency_mode=urgency_mode,
        fulfillment_mode=fulfillment_mode,
        max_distance_km=max_distance_km,
        lat=lat,
        lng=lng,
        exclude_mine=exclude_mine,
        sort=sort,
        pagination=PaginationParams(page=page, page_size=page_size),
    )
