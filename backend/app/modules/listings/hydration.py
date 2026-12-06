from sqlalchemy.orm import Session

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
from app.modules.identity.models import Capability, User
from app.modules.listings.models import Listing, ListingOemRef, ListingWant, VehicleMake
from app.modules.listings.schemas import (
    ListingAuthorSummary,
    ListingOemRefResponse,
    ListingResponse,
    ListingWantResponse,
    VehicleMakeResponse,
)
from app.modules.media.service import list_media_for_listings


def list_vehicle_makes(db: Session) -> list[VehicleMakeResponse]:
    rows = (
        db.query(VehicleMake).order_by(VehicleMake.sort_order.asc(), VehicleMake.name.asc()).all()
    )
    return [
        VehicleMakeResponse(id=r.id, code=r.code, name=r.name, sort_order=r.sort_order)
        for r in rows
    ]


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
        oem_refs_map[ref.listing_id].append(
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
        wants_map[want.listing_id].append(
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
                    avatar_media_id=author.avatar_media_id,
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
