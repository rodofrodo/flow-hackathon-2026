from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from core.security import get_current_user, get_optional_user
from db import models
from db.database import get_db
from schemas.listings import ListingCreateRequest, ListingFeedResponse, ListingUpdateRequest
from services import listing_service

router = APIRouter(prefix="/api/v1/listings", tags=["listings"])


@router.get("/feed", response_model=list[ListingFeedResponse])
def get_listings_feed(
    viewer: models.User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return listing_service.get_listings_feed(db, viewer)


@router.get("/mine", response_model=list[ListingFeedResponse])
def get_my_listings(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return listing_service.get_my_listings(db, current_user)


@router.post(
    "",
    response_model=ListingFeedResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_listing(
    data: ListingCreateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return listing_service.create_listing(db, current_user, data)


@router.put("/{listing_id}", response_model=ListingFeedResponse)
def update_listing(
    listing_id: int,
    data: ListingUpdateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return listing_service.update_listing(db, listing_id, current_user, data)


@router.delete("/{listing_id}")
def delete_listing(
    listing_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return listing_service.delete_listing(db, listing_id, current_user)
