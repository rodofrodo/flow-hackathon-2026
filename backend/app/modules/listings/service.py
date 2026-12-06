from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import (
    AccountType,
    FulfillmentMode,
    ListingStatus,
    ListingType,
    OemRefType,
    PartCategory,
    PartCondition,
    ProposalStatus,
    SettlementMode,
    TrustTier,
    UrgencyMode,
    VerificationStatus,
    WantType,
)
from app.core.errors import (
    ERR_CAPABILITY_NOT_FOUND,
    ERR_FORBIDDEN,
    ERR_LISTING_LOCKED,
    ERR_NOT_FOUND,
    ERR_VEHICLE_MAKE_NOT_FOUND,
    forbidden,
    not_found,
    unprocessable,
)
from app.core.geo import normalize_oem
from app.modules.identity.models import Capability, User
from app.modules.listings.models import Listing, ListingOemRef, ListingWant, VehicleMake
from app.modules.listings.schemas import (
    ListingAuthorSummary,
    ListingCreateRequest,
    ListingOemRefInput,
    ListingOemRefResponse,
    ListingResponse,
    ListingUpdateRequest,
    ListingWantInput,
    ListingWantResponse,
    VehicleMakeResponse,
    _validate_listing_invariants,
)
from app.modules.media.service import list_media_for_listings, sync_listing_media


def _to_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def expire_urgent_listings(db: Session) -> int:
    """Transition expired ACTIVE URGENT listings to EXPIRED."""
    now = datetime.now(UTC)
    expired_rows = (
        db.query(Listing)
        .filter(
            Listing.status == ListingStatus.ACTIVE.value,
            Listing.urgency_mode == UrgencyMode.URGENT.value,
            Listing.available_until.isnot(None),
            Listing.available_until < now,
        )
        .all()
    )
    if not expired_rows:
        return 0
    for row in expired_rows:
        row.status = ListingStatus.EXPIRED.value
        row.updated_at = now
    db.commit()
    return len(expired_rows)


def list_vehicle_makes(db: Session) -> list[VehicleMakeResponse]:
    rows = (
        db.query(VehicleMake).order_by(VehicleMake.sort_order.asc(), VehicleMake.name.asc()).all()
    )
    return [
        VehicleMakeResponse(id=r.id, code=r.code, name=r.name, sort_order=r.sort_order)
        for r in rows
    ]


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
    if not cap_ids:
        return
    found_ids = {
        c.id
        for c in db.query(Capability.id)
        .filter(Capability.id.in_(cap_ids), Capability.is_active.is_(True))
        .all()
    }
    missing = [cid for cid in cap_ids if cid not in found_ids]
    if missing:
        raise unprocessable(
            ERR_CAPABILITY_NOT_FOUND,
            f"Nie znaleziono specjalizacji o ID: {missing}.",
            {"wants": "Podano nieistniejącą lub nieaktywną specjalizację."},
        )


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


def hydrate_listings(db: Session, listings: list[Listing]) -> list[ListingResponse]:
    """Batch-load authors, makes, OEM refs, wants, and media without N+1 queries."""
    if not listings:
        return []

    listing_ids = [item.id for item in listings]
    author_ids = list({item.author_id for item in listings})
    make_ids = list({item.vehicle_make_id for item in listings if item.vehicle_make_id is not None})

    authors = {u.id: u for u in db.query(User).filter(User.id.in_(author_ids)).all()}
    makes = (
        {m.id: m for m in db.query(VehicleMake).filter(VehicleMake.id.in_(make_ids)).all()}
        if make_ids
        else {}
    )

    oem_ref_rows = (
        db.query(ListingOemRef)
        .filter(ListingOemRef.listing_id.in_(listing_ids))
        .order_by(ListingOemRef.id.asc())
        .all()
    )
    oem_refs_map: dict[int, list[ListingOemRefResponse]] = {lid: [] for lid in listing_ids}
    for ref in oem_ref_rows:
        oem_refs_map.setdefault(ref.listing_id, []).append(
            ListingOemRefResponse(
                id=ref.id,
                oem_number=ref.oem_number,
                oem_normalized=ref.oem_normalized,
                ref_type=OemRefType(ref.ref_type),
            )
        )

    want_rows = (
        db.query(ListingWant, Capability.code)
        .outerjoin(Capability, Capability.id == ListingWant.capability_id)
        .filter(ListingWant.listing_id.in_(listing_ids))
        .order_by(ListingWant.priority_weight.desc(), ListingWant.id.asc())
        .all()
    )
    wants_map: dict[int, list[ListingWantResponse]] = {lid: [] for lid in listing_ids}
    for want, cap_code in want_rows:
        wants_map.setdefault(want.listing_id, []).append(
            ListingWantResponse(
                id=want.id,
                want_type=WantType(want.want_type),
                part_category=PartCategory(want.part_category) if want.part_category else None,
                capability_id=want.capability_id,
                capability_code=cap_code,
                oem_normalized=want.oem_normalized,
                desired_condition=(
                    PartCondition(want.desired_condition) if want.desired_condition else None
                ),
                notes=want.notes or "",
                priority_weight=float(want.priority_weight),
            )
        )

    media_map = list_media_for_listings(db, listing_ids)

    results: list[ListingResponse] = []
    for item in listings:
        author = authors[item.author_id]
        make = makes.get(item.vehicle_make_id) if item.vehicle_make_id else None
        results.append(
            ListingResponse(
                id=item.id,
                author_id=item.author_id,
                author=ListingAuthorSummary(
                    id=author.id,
                    account_type=AccountType(author.account_type),
                    display_name=author.display_name,
                    company_name=author.company_name,
                    city=author.city or "",
                    verification_status=VerificationStatus(author.verification_status),
                    trust_score=author.trust_score,
                    trust_tier=TrustTier(author.trust_tier),
                ),
                listing_type=ListingType(item.listing_type),
                part_category=PartCategory(item.part_category),
                condition=PartCondition(item.condition),
                title=item.title,
                description=item.description or "",
                status=ListingStatus(item.status),
                settlement_mode=SettlementMode(item.settlement_mode),
                estimated_value_grosze=item.estimated_value_grosze,
                max_cash_adjustment_grosze=item.max_cash_adjustment_grosze,
                oem_number=item.oem_number,
                oem_normalized=item.oem_normalized,
                vehicle_make=(
                    VehicleMakeResponse(
                        id=make.id, code=make.code, name=make.name, sort_order=make.sort_order
                    )
                    if make
                    else None
                ),
                model_name=item.model_name,
                engine_spec=item.engine_spec,
                year_from=item.year_from,
                year_to=item.year_to,
                external_vehicle_id=item.external_vehicle_id,
                condition_checklist=item.condition_checklist or {},
                urgency_mode=UrgencyMode(item.urgency_mode),
                available_from=item.available_from,
                available_until=item.available_until,
                fulfillment_mode=FulfillmentMode(item.fulfillment_mode),
                city=item.city,
                location_lat=item.location_lat,
                location_lng=item.location_lng,
                oem_refs=oem_refs_map.get(item.id, []),
                wants=wants_map.get(item.id, []),
                media=media_map.get(item.id, []),
                created_at=item.created_at,
                updated_at=item.updated_at,
            )
        )
    return results


def create_listing(
    db: Session,
    current_user: User,
    data: ListingCreateRequest,
    cfg: Settings,
) -> ListingResponse:
    _validate_vehicle_make(db, data.vehicle_make_id)
    _validate_wants_capabilities(db, data.wants)

    now = datetime.now(UTC)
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
        available_from=_to_utc(data.available_from),
        available_until=_to_utc(data.available_until),
        fulfillment_mode=data.fulfillment_mode.value,
        city=data.city or current_user.city or cfg.default_city,
        location_lat=(
            data.location_lat
            if data.location_lat is not None
            else (
                current_user.location_lat
                if current_user.location_lat is not None
                else cfg.default_lat
            )
        ),
        location_lng=(
            data.location_lng
            if data.location_lng is not None
            else (
                current_user.location_lng
                if current_user.location_lng is not None
                else cfg.default_lng
            )
        ),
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
    expire_urgent_listings(db)
    listing = db.query(Listing).filter(Listing.id == listing_id).first()
    if listing is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono ogłoszenia.")
    return hydrate_listings(db, [listing])[0]


def get_listing_or_404(db: Session, listing_id: int) -> Listing:
    expire_urgent_listings(db)
    listing = db.query(Listing).filter(Listing.id == listing_id).first()
    if listing is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono ogłoszenia.")
    return listing


def update_listing(
    db: Session,
    listing_id: int,
    current_user: User,
    data: ListingUpdateRequest,
    cfg: Settings,
) -> ListingResponse:
    expire_urgent_listings(db)
    listing = db.query(Listing).filter(Listing.id == listing_id).first()
    if listing is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono ogłoszenia.")
    if listing.author_id != current_user.id:
        raise forbidden(ERR_FORBIDDEN, "Możesz edytować wyłącznie własne ogłoszenia.")
    if listing.status == ListingStatus.COMPLETED.value:
        raise unprocessable(
            ERR_LISTING_LOCKED,
            "Zakończonego ogłoszenia nie można już edytować.",
            {"status": "Ogłoszenie jest już zakończone."},
        )

    fields_set = data.model_fields_set
    if "vehicle_make_id" in fields_set:
        _validate_vehicle_make(db, data.vehicle_make_id)
        listing.vehicle_make_id = data.vehicle_make_id
    if "wants" in fields_set and data.wants is not None:
        _validate_wants_capabilities(db, data.wants)

    if "part_category" in fields_set and data.part_category is not None:
        listing.part_category = data.part_category.value
    if "condition" in fields_set and data.condition is not None:
        listing.condition = data.condition.value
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
    if "status" in fields_set and data.status is not None:
        listing.status = data.status.value
    if "settlement_mode" in fields_set and data.settlement_mode is not None:
        listing.settlement_mode = data.settlement_mode.value
    if "estimated_value_grosze" in fields_set and data.estimated_value_grosze is not None:
        listing.estimated_value_grosze = data.estimated_value_grosze
    if "max_cash_adjustment_grosze" in fields_set:
        listing.max_cash_adjustment_grosze = data.max_cash_adjustment_grosze
    if "oem_number" in fields_set:
        clean_oem = data.oem_number.strip() if data.oem_number else None
        listing.oem_number = clean_oem or None
        listing.oem_normalized = normalize_oem(clean_oem)
    if "model_name" in fields_set:
        listing.model_name = data.model_name.strip() if data.model_name else None
    if "engine_spec" in fields_set:
        listing.engine_spec = data.engine_spec.strip() if data.engine_spec else None
    if "year_from" in fields_set:
        listing.year_from = data.year_from
    if "year_to" in fields_set:
        listing.year_to = data.year_to
    if "external_vehicle_id" in fields_set:
        listing.external_vehicle_id = data.external_vehicle_id
    if "condition_checklist" in fields_set and data.condition_checklist is not None:
        listing.condition_checklist = data.condition_checklist
    if "urgency_mode" in fields_set and data.urgency_mode is not None:
        listing.urgency_mode = data.urgency_mode.value
    if "available_from" in fields_set:
        listing.available_from = _to_utc(data.available_from)
    if "available_until" in fields_set:
        listing.available_until = _to_utc(data.available_until)
    if "fulfillment_mode" in fields_set and data.fulfillment_mode is not None:
        listing.fulfillment_mode = data.fulfillment_mode.value
    if "city" in fields_set and data.city is not None:
        listing.city = data.city.strip() or listing.city
    if "location_lat" in fields_set and data.location_lat is not None:
        listing.location_lat = data.location_lat
    if "location_lng" in fields_set and data.location_lng is not None:
        listing.location_lng = data.location_lng

    try:
        listing.condition_checklist = _validate_listing_invariants(
            listing_type=ListingType(listing.listing_type),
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

    now = datetime.now(UTC)
    listing.updated_at = now
    current_user.last_active_at = now
    db.commit()
    db.refresh(listing)
    return hydrate_listings(db, [listing])[0]


def delete_listing(db: Session, listing_id: int, current_user: User) -> dict[str, object]:
    from app.modules.transactions.models import Proposal

    listing = db.query(Listing).filter(Listing.id == listing_id).first()
    if listing is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono ogłoszenia.")
    if listing.author_id != current_user.id:
        raise forbidden(ERR_FORBIDDEN, "Możesz usunąć wyłącznie własne ogłoszenie.")

    active_proposals = (
        db.query(Proposal)
        .filter(
            (Proposal.listing_id == listing_id) | (Proposal.offered_listing_id == listing_id),
            Proposal.status.in_(
                [
                    ProposalStatus.PENDING.value,
                    ProposalStatus.ACCEPTED.value,
                    ProposalStatus.DISPUTED.value,
                ]
            ),
        )
        .count()
    )
    if active_proposals > 0:
        raise unprocessable(
            ERR_LISTING_LOCKED,
            "Nie można zarchiwizować ogłoszenia z aktywnymi propozycjami wymiany.",
            {"listing_id": "Zamknij lub rozstrzygnij aktywne propozycje."},
        )

    has_any_proposals = (
        db.query(Proposal)
        .filter((Proposal.listing_id == listing_id) | (Proposal.offered_listing_id == listing_id))
        .count()
        > 0
    )
    if has_any_proposals or listing.status != ListingStatus.DRAFT.value:
        listing.status = ListingStatus.ARCHIVED.value
        listing.updated_at = datetime.now(UTC)
        db.commit()
        return {"status": "archived", "id": listing_id}

    db.delete(listing)
    db.commit()
    return {"status": "deleted", "id": listing_id}
