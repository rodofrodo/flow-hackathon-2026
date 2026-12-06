from fastapi import APIRouter, Query, status

from app.core.deps import AppSettings, CurrentUser, DbSession
from app.core.enums import ListingStatus
from app.modules.listings import service
from app.modules.listings.schemas import (
    ListingCreateRequest,
    ListingResponse,
    ListingUpdateRequest,
    VehicleMakeResponse,
)

router = APIRouter(prefix="/api/v1", tags=["listings"])


@router.get("/vehicle-makes", response_model=list[VehicleMakeResponse])
def get_vehicle_makes(db: DbSession):
    return service.list_vehicle_makes(db)


@router.post("/listings", response_model=ListingResponse, status_code=status.HTTP_201_CREATED)
def create_listing(
    data: ListingCreateRequest,
    current_user: CurrentUser,
    cfg: AppSettings,
    db: DbSession,
):
    return service.create_listing(db, current_user, data, cfg)


@router.get("/listings/mine", response_model=list[ListingResponse])
def get_my_listings(
    current_user: CurrentUser,
    db: DbSession,
    status_filter: ListingStatus | None = Query(default=None, alias="status"),
):
    return service.list_my_listings(db, current_user, status_filter=status_filter)


@router.get("/listings/{listing_id}", response_model=ListingResponse)
def get_listing(listing_id: int, db: DbSession):
    return service.get_listing_detail(db, listing_id)


@router.put("/listings/{listing_id}", response_model=ListingResponse)
def update_listing(
    listing_id: int,
    data: ListingUpdateRequest,
    current_user: CurrentUser,
    cfg: AppSettings,
    db: DbSession,
):
    return service.update_listing(db, listing_id, current_user, data, cfg)


@router.delete("/listings/{listing_id}")
def delete_listing(
    listing_id: int,
    current_user: CurrentUser,
    cfg: AppSettings,
    db: DbSession,
):
    return service.delete_listing(db, listing_id, current_user, cfg=cfg)
