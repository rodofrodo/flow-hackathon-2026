from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import (
    ListingStatus,
    ListingType,
    PartCategory,
    PartCondition,
    ProposalStatus,
    SettlementMode,
    UrgencyMode,
)
from app.core.errors import (
    ERR_FORBIDDEN,
    ERR_LISTING_LOCKED,
    ERR_NOT_FOUND,
    ERR_VEHICLE_MAKE_NOT_FOUND,
    forbidden,
    not_found,
    unprocessable,
)
from app.core.geo import normalize_city_key, normalize_oem, require_polish_city
from app.core.time import to_utc, utcnow
from app.modules.identity.capabilities_service import ensure_active_capabilities_exist
from app.modules.identity.models import User
from app.modules.listings.hydration import hydrate_listings
from app.modules.listings.models import Listing, ListingOemRef, ListingWant, VehicleMake
from app.modules.listings.schemas import (
    ListingCreateRequest,
    ListingOemRefInput,
    ListingResponse,
    ListingUpdateRequest,
    ListingWantInput,
    _validate_listing_invariants,
)
from app.modules.media.models import MediaAsset
from app.modules.media.service import delete_media_files, sync_listing_media
from app.modules.transactions.models import Proposal


def expire_urgent_listings(db: Session) -> int:
    """Transition expired ACTIVE URGENT listings to EXPIRED using a bulk UPDATE."""
    now = utcnow()
    updated = (
        db.query(Listing)
        .filter(
            Listing.status == ListingStatus.ACTIVE.value,
            Listing.urgency_mode == UrgencyMode.URGENT.value,
            Listing.available_until.isnot(None),
            Listing.available_until < now,
        )
        .update(
            {"status": ListingStatus.EXPIRED.value, "updated_at": now},
            synchronize_session=False,
        )
    )
    if updated > 0:
        db.commit()
    return updated


def _validate_vehicle_make(db: Session, vehicle_make_id: int | None) -> None:
    if vehicle_make_id is None:
        return
    exists = db.query(VehicleMake.id).filter(VehicleMake.id == vehicle_make_id).first()
    if not exists:
        raise unprocessable(
            ERR_VEHICLE_MAKE_NOT_FOUND,
            f"Nie znaleziono marki pojazdu o ID {vehicle_make_id}.",
            {"vehicle_make_id": "Nieistniejąca marka pojazdu."},
        )


def _validate_wants_capabilities(db: Session, wants: list[ListingWantInput]) -> None:
    cap_ids = [w.capability_id for w in wants if w.capability_id is not None]
    ensure_active_capabilities_exist(db, cap_ids, field_name="wants")


def _replace_oem_refs(db: Session, listing_id: int, refs: list[ListingOemRefInput]) -> None:
    db.query(ListingOemRef).filter(ListingOemRef.listing_id == listing_id).delete()
    seen: set[str] = set()
    for item in refs:
        norm = normalize_oem(item.oem_number)
        if not norm or norm in seen:
            continue
        seen.add(norm)
        db.add(
            ListingOemRef(
                listing_id=listing_id,
                oem_number=item.oem_number.strip(),
                oem_normalized=norm,
                ref_type=item.ref_type.value,
            )
        )


def _replace_wants(db: Session, listing_id: int, wants: list[ListingWantInput]) -> None:
    db.query(ListingWant).filter(ListingWant.listing_id == listing_id).delete()
    for item in wants:
        db.add(
            ListingWant(
                listing_id=listing_id,
                want_type=item.want_type.value,
                part_category=item.part_category.value if item.part_category else None,
                capability_id=item.capability_id,
                oem_normalized=normalize_oem(item.oem_number) if item.oem_number else None,
                desired_condition=(
                    item.desired_condition.value if item.desired_condition else None
                ),
                notes=item.notes,
                priority_weight=item.priority_weight,
            )
        )


def get_listing_or_404(db: Session, listing_id: int) -> Listing:
    expire_urgent_listings(db)
    listing = db.query(Listing).filter(Listing.id == listing_id).first()
    if listing is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono ogłoszenia.")
    return listing


def create_listing(
    db: Session,
    current_user: User,
    data: ListingCreateRequest,
    cfg: Settings,
) -> ListingResponse:
    assert data.part_category is not None
    _validate_vehicle_make(db, data.vehicle_make_id)
    _validate_wants_capabilities(db, data.wants)

    raw_listing_city = data.city.strip() if data.city else (current_user.city or cfg.default_city)
    listing_city, city_lat, city_lng = require_polish_city(
        raw_listing_city, postal_code=current_user.postal_code
    )
    city_matches_user = bool(
        current_user.city
        and normalize_city_key(listing_city) == normalize_city_key(current_user.city)
    )
    resolved_lat = (
        data.location_lat
        if data.location_lat is not None
        else (
            current_user.location_lat
            if city_matches_user and current_user.location_lat is not None
            else city_lat
        )
    )
    resolved_lng = (
        data.location_lng
        if data.location_lng is not None
        else (
            current_user.location_lng
            if city_matches_user and current_user.location_lng is not None
            else city_lng
        )
    )

    now = utcnow()
    listing = Listing(
        author_id=current_user.id,
        listing_type=data.listing_type.value,
        part_category=data.part_category.value,
        condition=data.condition.value,
        title=data.title,
        description=data.description,
        status=data.status.value,
        settlement_mode=data.settlement_mode.value,
        estimated_value_grosze=data.estimated_value_grosze,
        max_cash_adjustment_grosze=data.max_cash_adjustment_grosze,
        oem_number=data.oem_number,
        oem_normalized=normalize_oem(data.oem_number),
        vehicle_make_id=data.vehicle_make_id,
        model_name=data.model_name,
        engine_spec=data.engine_spec,
        year_from=data.year_from,
        year_to=data.year_to,
        external_vehicle_id=data.external_vehicle_id,
        condition_checklist=data.condition_checklist,
        urgency_mode=data.urgency_mode.value,
        available_from=to_utc(data.available_from),
        available_until=to_utc(data.available_until),
        fulfillment_mode=data.fulfillment_mode.value,
        city=listing_city,
        location_lat=resolved_lat,
        location_lng=resolved_lng,
        created_at=now,
        updated_at=now,
    )
    db.add(listing)
    db.flush()

    _replace_oem_refs(db, listing.id, data.oem_refs)
    _replace_wants(db, listing.id, data.wants)
    if data.media_ids:
        sync_listing_media(
            db,
            owner_id=current_user.id,
            listing_id=listing.id,
            media_ids=data.media_ids,
            max_per_listing=cfg.media_max_per_listing,
        )

    current_user.last_active_at = now
    db.commit()
    db.refresh(listing)
    return hydrate_listings(db, [listing])[0]


def list_my_listings(
    db: Session,
    current_user: User,
    status_filter: ListingStatus | None = None,
) -> list[ListingResponse]:
    expire_urgent_listings(db)
    query = db.query(Listing).filter(Listing.author_id == current_user.id)
    if status_filter is not None:
        query = query.filter(Listing.status == status_filter.value)
    rows = query.order_by(Listing.created_at.desc(), Listing.id.desc()).all()
    return hydrate_listings(db, rows)


def get_listing_detail(db: Session, listing_id: int) -> ListingResponse:
    listing = get_listing_or_404(db, listing_id)
    return hydrate_listings(db, [listing])[0]


def _apply_listing_field_updates(
    listing: Listing,
    data: ListingUpdateRequest,
    fields_set: set[str],
    *,
    postal_code: str | None = None,
) -> None:
    enum_fields = (
        "part_category",
        "condition",
        "status",
        "settlement_mode",
        "urgency_mode",
        "fulfillment_mode",
    )
    for field in enum_fields:
        if field in fields_set and getattr(data, field) is not None:
            setattr(listing, field, getattr(data, field).value)

    if "title" in fields_set and data.title is not None:
        clean_title = data.title.strip()
        if len(clean_title) < 4:
            raise unprocessable(
                detail="Tytuł ogłoszenia musi mieć co najmniej 4 znaki.",
                fields={"title": "Minimum 4 znaki."},
            )
        listing.title = clean_title
    if "description" in fields_set and data.description is not None:
        listing.description = data.description.strip()
    if "estimated_value_grosze" in fields_set and data.estimated_value_grosze is not None:
        listing.estimated_value_grosze = data.estimated_value_grosze
    if "max_cash_adjustment_grosze" in fields_set:
        listing.max_cash_adjustment_grosze = data.max_cash_adjustment_grosze
    if "oem_number" in fields_set:
        clean_oem = data.oem_number.strip() if data.oem_number else None
        listing.oem_number = clean_oem or None
        listing.oem_normalized = normalize_oem(clean_oem)

    for nullable_text in ("model_name", "engine_spec"):
        if nullable_text in fields_set:
            raw_val = getattr(data, nullable_text)
            setattr(listing, nullable_text, raw_val.strip() if raw_val else None)

    for nullable_direct in ("year_from", "year_to", "external_vehicle_id"):
        if nullable_direct in fields_set:
            setattr(listing, nullable_direct, getattr(data, nullable_direct))

    if "condition_checklist" in fields_set and data.condition_checklist is not None:
        listing.condition_checklist = data.condition_checklist
    if "available_from" in fields_set:
        listing.available_from = to_utc(data.available_from)
    if "available_until" in fields_set:
        listing.available_until = to_utc(data.available_until)
    city_changed = False
    city_lat: float | None = None
    city_lng: float | None = None
    if "city" in fields_set and data.city is not None:
        canonical_city, city_lat, city_lng = require_polish_city(
            data.city, postal_code=postal_code
        )
        city_changed = normalize_city_key(canonical_city) != normalize_city_key(listing.city)
        listing.city = canonical_city
    if "location_lat" in fields_set and data.location_lat is not None:
        listing.location_lat = data.location_lat
    if "location_lng" in fields_set and data.location_lng is not None:
        listing.location_lng = data.location_lng
    if (
        city_changed
        and city_lat is not None
        and city_lng is not None
        and ("location_lat" not in fields_set or data.location_lat is None)
        and ("location_lng" not in fields_set or data.location_lng is None)
    ):
        listing.location_lat = city_lat
        listing.location_lng = city_lng


def update_listing(
    db: Session,
    listing_id: int,
    current_user: User,
    data: ListingUpdateRequest,
    cfg: Settings,
) -> ListingResponse:
    listing = get_listing_or_404(db, listing_id)
    if listing.author_id != current_user.id:
        raise forbidden(ERR_FORBIDDEN, "Możesz edytować wyłącznie własne ogłoszenia.")
    if listing.status == ListingStatus.COMPLETED.value:
        raise unprocessable(
            ERR_LISTING_LOCKED,
            "Zakończonego ogłoszenia nie można już edytować.",
            {"status": "Ogłoszenie jest już zakończone."},
        )

    fields_set = data.model_fields_set
    if "listing_type" in fields_set and data.listing_type is not None:
        if (listing.listing_type == ListingType.SERVICE.value) != (
            data.listing_type == ListingType.SERVICE
        ):
            raise unprocessable(
                detail="Nie można zmienić ogłoszenia między częścią a usługą.",
                fields={"listing_type": "Niedozwolona zmiana typu ogłoszenia."},
            )
        listing.listing_type = data.listing_type.value
    if "vehicle_make_id" in fields_set:
        _validate_vehicle_make(db, data.vehicle_make_id)
        listing.vehicle_make_id = data.vehicle_make_id
    if "wants" in fields_set and data.wants is not None:
        _validate_wants_capabilities(db, data.wants)

    _apply_listing_field_updates(
        listing, data, fields_set, postal_code=current_user.postal_code
    )

    try:
        listing.condition_checklist = _validate_listing_invariants(
            listing_type=ListingType(listing.listing_type),
            part_category=PartCategory(listing.part_category),
            condition=PartCondition(listing.condition),
            settlement_mode=SettlementMode(listing.settlement_mode),
            max_cash_adjustment_grosze=listing.max_cash_adjustment_grosze,
            year_from=listing.year_from,
            year_to=listing.year_to,
            urgency_mode=UrgencyMode(listing.urgency_mode),
            available_from=listing.available_from,
            available_until=listing.available_until,
            condition_checklist=listing.condition_checklist or {},
            status=ListingStatus(listing.status),
        )
    except ValueError as exc:
        raise unprocessable(detail=str(exc)) from exc

    if "oem_refs" in fields_set and data.oem_refs is not None:
        _replace_oem_refs(db, listing.id, data.oem_refs)
    if "wants" in fields_set and data.wants is not None:
        _replace_wants(db, listing.id, data.wants)
    if "media_ids" in fields_set and data.media_ids is not None:
        sync_listing_media(
            db,
            owner_id=current_user.id,
            listing_id=listing.id,
            media_ids=data.media_ids,
            max_per_listing=cfg.media_max_per_listing,
        )

    now = utcnow()
    listing.updated_at = now
    current_user.last_active_at = now
    db.commit()
    db.refresh(listing)
    return hydrate_listings(db, [listing])[0]


def delete_listing(
    db: Session,
    listing_id: int,
    current_user: User,
    cfg: Settings | None = None,
) -> dict[str, object]:
    listing = db.query(Listing).filter(Listing.id == listing_id).first()
    if listing is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono ogłoszenia.")
    if listing.author_id != current_user.id:
        raise forbidden(ERR_FORBIDDEN, "Możesz usunąć wyłącznie własne ogłoszenie.")

    proposal_statuses = [
        row[0]
        for row in db.query(Proposal.status)
        .filter((Proposal.listing_id == listing_id) | (Proposal.offered_listing_id == listing_id))
        .all()
    ]
    active_statuses = {
        ProposalStatus.PENDING.value,
        ProposalStatus.ACCEPTED.value,
        ProposalStatus.DISPUTED.value,
    }
    if any(status_val in active_statuses for status_val in proposal_statuses):
        raise unprocessable(
            ERR_LISTING_LOCKED,
            "Nie można zarchiwizować ogłoszenia z aktywnymi propozycjami wymiany.",
            {"listing_id": "Zamknij lub rozstrzygnij aktywne propozycje."},
        )

    if proposal_statuses or listing.status != ListingStatus.DRAFT.value:
        listing.status = ListingStatus.ARCHIVED.value
        listing.updated_at = utcnow()
        db.commit()
        return {"status": "archived", "id": listing_id}

    storage_keys = (
        [
            row[0]
            for row in db.query(MediaAsset.storage_key)
            .filter(MediaAsset.listing_id == listing_id)
            .all()
        ]
        if cfg is not None
        else []
    )
    db.delete(listing)
    db.commit()
    if cfg is not None and storage_keys:
        delete_media_files(storage_keys, cfg)
    return {"status": "deleted", "id": listing_id}
