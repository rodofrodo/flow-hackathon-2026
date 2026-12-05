from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from sqlalchemy import or_

from core.exceptions import bad_request, forbidden, not_found, unprocessable
from db import models
from levels import XP_REWARD_COMPLETE_LISTING, XP_REWARD_CREATE_LISTING
from schemas.listings import (
    ListingCreateRequest,
    ListingFeedResponse,
    ListingItemInput,
    ListingUpdateRequest,
)
from services.catalog_service import get_user_skills_list, validate_catalog_items_map
from services.scoring_service import (
    compute_listing_data,
    get_active_boosts_map,
    load_listing_items_map,
)

def not_expired():
    """Warunek SQL: ogłoszenie STRICT po końcu okna jest przeterminowane."""
    return or_(
        models.Listing.time_mode != "STRICT",
        models.Listing.ends_at.is_(None),
        models.Listing.ends_at > datetime.now(timezone.utc),
    )

def get_owned_listing(
    db: Session,
    listing_id: int,
    user_id: int,
    forbidden_detail: str,
) -> models.Listing:
    listing = db.query(models.Listing).filter(models.Listing.id == listing_id).first()
    if not listing:
        raise not_found("Nie znaleziono ogłoszenia.")
    if listing.user_id != user_id:
        raise forbidden(forbidden_detail)
    return listing


def _replace_listing_items(
    db: Session,
    listing_id: int,
    items: list[ListingItemInput],
    catalog_by_id: dict[int, models.CatalogItem],
) -> None:
    db.query(models.ListingItem).filter(models.ListingItem.listing_id == listing_id).delete()
    for item in items:
        cat = catalog_by_id[item.item_id]
        db.add(
            models.ListingItem(
                listing_id=listing_id,
                item_id=cat.id,
                side=item.side,
                quantity=item.quantity,
                unit=item.unit or cat.default_unit,
                weight=item.weight,
            )
        )


def _validate_strict_window(starts_at: datetime | None, ends_at: datetime | None) -> None:
    if starts_at is None or ends_at is None or ends_at <= starts_at:
        raise unprocessable("Dla trybu STRICT podaj poprawne daty początku i końca okna.")


def get_listings_feed(
    db: Session,
    viewer: models.User | None,
) -> list[ListingFeedResponse]:
    viewer_skills = get_user_skills_list(db, viewer.id) if viewer else []
    active_boosts = get_active_boosts_map(db)

    rows = (
        db.query(models.Listing, models.User)
        .join(models.User, models.Listing.user_id == models.User.id)
        .filter(
            models.Listing.active.is_(True),
            models.Listing.status == "ACTIVE",
            not_expired(),
        )
        .order_by(models.Listing.created_at.desc())
        .all()
    )
    items_map = load_listing_items_map(db, [listing.id for listing, _ in rows])

    feed = [
        compute_listing_data(
            db=db,
            listing=listing,
            author=author,
            viewer=viewer,
            viewer_skills=viewer_skills,
            active_boosts_by_item=active_boosts,
            item_rows=items_map.get(listing.id, []),
        )[0]
        for listing, author in rows
    ]
    feed.sort(key=lambda item: item.match_score, reverse=True)
    return feed


def get_my_listings(
    db: Session,
    current_user: models.User,
) -> list[ListingFeedResponse]:
    viewer_skills = get_user_skills_list(db, current_user.id)
    active_boosts = get_active_boosts_map(db)

    listings = (
        db.query(models.Listing)
        .filter(models.Listing.user_id == current_user.id)
        .order_by(models.Listing.created_at.desc())
        .all()
    )
    items_map = load_listing_items_map(db, [listing.id for listing in listings])

    return [
        compute_listing_data(
            db=db,
            listing=listing,
            author=current_user,
            viewer=current_user,
            viewer_skills=viewer_skills,
            active_boosts_by_item=active_boosts,
            item_rows=items_map.get(listing.id, []),
        )[0]
        for listing in listings
    ]


def create_listing(
    db: Session,
    current_user: models.User,
    data: ListingCreateRequest,
) -> ListingFeedResponse:
    item_ids = {item.item_id for item in data.items if item.item_id is not None}
    catalog_by_id = validate_catalog_items_map(db, item_ids)

    loc_label = (
        data.location.label.strip()
        if data.location and data.location.label
        else current_user.community
    )
    loc_lat = data.location.lat if data.location else current_user.location_lat
    loc_lng = data.location.lng if data.location else current_user.location_lng

    listing = models.Listing(
        user_id=current_user.id,
        title=data.title.strip(),
        description=data.description.strip(),
        pillar=data.pillar,
        status=data.status,
        time_mode=data.time_mode or "FLEXIBLE",
        starts_at=data.starts_at,
        ends_at=data.ends_at,
        location_label=loc_label,
        location_lat=loc_lat,
        location_lng=loc_lng,
        active=(data.status == "ACTIVE"),
    )
    db.add(listing)
    db.flush()

    _replace_listing_items(db, listing.id, data.items, catalog_by_id)

    try:
        current_user.xp = (current_user.xp or 0) + XP_REWARD_CREATE_LISTING
        db.commit()
    except IntegrityError:
        db.rollback()
        raise bad_request("Duplikat pozycji (listing_id, item_id, side).")

    db.refresh(listing)
    db.refresh(current_user)
    viewer_skills = get_user_skills_list(db, current_user.id)
    active_boosts = get_active_boosts_map(db)
    listing_out, _ = compute_listing_data(
        db=db,
        listing=listing,
        author=current_user,
        viewer=current_user,
        viewer_skills=viewer_skills,
        active_boosts_by_item=active_boosts,
        xp_awarded=XP_REWARD_CREATE_LISTING,
    )
    return listing_out


def update_listing(
    db: Session,
    listing_id: int,
    current_user: models.User,
    data: ListingUpdateRequest,
) -> ListingFeedResponse:
    listing = get_owned_listing(
        db, listing_id, current_user.id, "Możesz edytować tylko własne ogłoszenia."
    )

    if data.title is not None:
        clean_title = data.title.strip()
        if not clean_title:
            raise unprocessable("Tytuł ogłoszenia nie może być pusty.")
        listing.title = clean_title
    if data.description is not None:
        listing.description = data.description.strip()
    if data.pillar is not None:
        listing.pillar = data.pillar
    if data.status is not None:
        listing.status = data.status
        listing.active = data.status == "ACTIVE"
    if data.location is not None and data.location.label.strip():
        listing.location_label = data.location.label.strip()
        listing.location_lat = data.location.lat
        listing.location_lng = data.location.lng

    next_mode = data.availability_mode or data.time_mode
    if next_mode is not None:
        listing.time_mode = next_mode
        if next_mode == "FLEXIBLE":
            listing.starts_at = None
            listing.ends_at = None

    next_start = data.available_from or data.starts_at
    next_end = data.available_until or data.ends_at
    if listing.time_mode == "STRICT":
        if next_start is not None:
            listing.starts_at = next_start
        if next_end is not None:
            listing.ends_at = next_end
        _validate_strict_window(listing.starts_at, listing.ends_at)
    elif next_start is not None or next_end is not None:
        start_val = next_start or listing.starts_at
        end_val = next_end or listing.ends_at
        if start_val is not None and end_val is not None and end_val <= start_val:
            raise unprocessable("Koniec okna czasowego musi być późniejszy niż początek.")
        listing.starts_at = start_val
        listing.ends_at = end_val

    if data.items is not None:
        offering = [i for i in data.items if i.side == "OFFER"]
        wanting = [i for i in data.items if i.side == "WANT"]
        if not offering or not wanting:
            raise unprocessable(
                "Dodaj co najmniej jedną pozycję w sekcji „Co oferujesz” oraz „Czego oczekujesz”."
            )
        item_ids = {item.item_id for item in data.items if item.item_id is not None}
        catalog_by_id = validate_catalog_items_map(db, item_ids)
        _replace_listing_items(db, listing.id, data.items, catalog_by_id)

    xp_awarded = 0
    if listing.status == "CLOSED" and not listing.completion_xp_awarded:
        listing.completion_xp_awarded = True
        current_user.xp = (current_user.xp or 0) + XP_REWARD_COMPLETE_LISTING
        xp_awarded = XP_REWARD_COMPLETE_LISTING

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise bad_request("Duplikat pozycji (listing_id, item_id, side).")

    db.refresh(listing)
    db.refresh(current_user)
    viewer_skills = get_user_skills_list(db, current_user.id)
    active_boosts = get_active_boosts_map(db)
    return compute_listing_data(
        db=db,
        listing=listing,
        author=current_user,
        viewer=current_user,
        viewer_skills=viewer_skills,
        active_boosts_by_item=active_boosts,
        xp_awarded=xp_awarded,
    )[0]


def delete_listing(
    db: Session,
    listing_id: int,
    current_user: models.User,
) -> dict[str, str | int]:
    listing = get_owned_listing(
        db, listing_id, current_user.id, "Możesz usunąć tylko własne ogłoszenia."
    )

    match_ids = [
        row.id
        for row in db.query(models.Match.id).filter(models.Match.listing_id == listing.id).all()
    ]
    if match_ids:
        db.query(models.MatchMessage).filter(models.MatchMessage.match_id.in_(match_ids)).delete(
            synchronize_session=False
        )
        db.query(models.MatchOfferedItem).filter(
            models.MatchOfferedItem.match_id.in_(match_ids)
        ).delete(synchronize_session=False)
        db.query(models.MatchMember).filter(models.MatchMember.match_id.in_(match_ids)).delete(
            synchronize_session=False
        )
        db.query(models.Match).filter(models.Match.id.in_(match_ids)).delete(
            synchronize_session=False
        )

    db.query(models.MatchMember).filter(models.MatchMember.listing_id == listing.id).delete(
        synchronize_session=False
    )
    db.query(models.ListingItem).filter(models.ListingItem.listing_id == listing.id).delete(
        synchronize_session=False
    )
    db.delete(listing)
    db.commit()
    return {"status": "deleted", "id": listing_id}
