from sqlalchemy import exists, func, or_
from sqlalchemy.orm import Session

from app.core.enums import (
    AccountType,
    CashPayer,
    FulfillmentMode,
    ListingSort,
    ListingStatus,
    ListingType,
    PartCategory,
    PartCondition,
    SettlementMode,
    UrgencyMode,
)
from app.core.geo import haversine_km, normalize_oem
from app.core.pagination import PaginationParams
from app.core.time import to_utc
from app.modules.identity.models import User
from app.modules.listings.models import Listing, ListingOemRef
from app.modules.listings.schemas import ListingResponse
from app.modules.listings.service import expire_urgent_listings, hydrate_listings
from app.modules.matching.schemas import (
    ListingFeedItem,
    ListingFeedResponse,
    ListingMatchEvaluation,
)
from app.modules.matching.scoring import batch_evaluate_listings


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _apply_filters(
    query,
    *,
    current_user: User | None,
    account_type: AccountType | None,
    listing_type: ListingType | None,
    part_category: PartCategory | None,
    condition: PartCondition | None,
    settlement_mode: SettlementMode | None,
    vehicle_make_id: int | None,
    year: int | None,
    urgency_mode: UrgencyMode | None,
    fulfillment_mode: FulfillmentMode | None,
    exclude_mine: bool,
):
    if account_type is not None:
        query = query.filter(User.account_type == account_type.value)
    if listing_type is not None:
        query = query.filter(Listing.listing_type == listing_type.value)
    if part_category is not None:
        query = query.filter(Listing.part_category == part_category.value)
    if condition is not None:
        query = query.filter(Listing.condition == condition.value)
    if settlement_mode is not None:
        query = query.filter(Listing.settlement_mode == settlement_mode.value)
    if vehicle_make_id is not None:
        query = query.filter(Listing.vehicle_make_id == vehicle_make_id)
    if year is not None:
        query = query.filter(
            or_(Listing.year_from.is_(None), Listing.year_from <= year),
            or_(Listing.year_to.is_(None), Listing.year_to >= year),
        )
    if urgency_mode is not None:
        query = query.filter(Listing.urgency_mode == urgency_mode.value)
    if fulfillment_mode is not None:
        query = query.filter(Listing.fulfillment_mode == fulfillment_mode.value)
    if exclude_mine and current_user is not None:
        query = query.filter(Listing.author_id != current_user.id)
    return query


def _apply_text_search(query, db: Session, q: str | None):
    if not q or not q.strip():
        return query

    q_text = q.strip()
    escaped_text = _escape_like(q_text)
    q_oem = normalize_oem(q_text)
    dialect_name = db.get_bind().dialect.name if db.get_bind() else "sqlite"

    text_filters = [
        Listing.title.ilike(f"%{escaped_text}%", escape="\\"),
        Listing.description.ilike(f"%{escaped_text}%", escape="\\"),
        Listing.model_name.ilike(f"%{escaped_text}%", escape="\\"),
        Listing.engine_spec.ilike(f"%{escaped_text}%", escape="\\"),
    ]
    if q_oem:
        escaped_oem = _escape_like(q_oem)
        text_filters.append(Listing.oem_normalized.ilike(f"%{escaped_oem}%", escape="\\"))
        text_filters.append(
            exists().where(
                ListingOemRef.listing_id == Listing.id,
                ListingOemRef.oem_normalized.ilike(f"%{escaped_oem}%", escape="\\"),
            )
        )
        if dialect_name == "postgresql":
            text_filters.append(func.similarity(Listing.oem_normalized, q_oem) >= 0.35)
            text_filters.append(
                exists().where(
                    ListingOemRef.listing_id == Listing.id,
                    func.similarity(ListingOemRef.oem_normalized, q_oem) >= 0.35,
                )
            )
    if dialect_name == "postgresql":
        text_filters.append(func.similarity(Listing.title, q_text) >= 0.25)

    return query.filter(or_(*text_filters))


def _merge_feed_items(
    hydrated: list[ListingResponse],
    evals: dict[int, ListingMatchEvaluation],
    ref_lat: float | None,
    ref_lng: float | None,
) -> list[ListingFeedItem]:
    items: list[ListingFeedItem] = []
    for base in hydrated:
        ev = evals.get(base.id)
        dist = (
            ev.distance_km
            if ev is not None
            else haversine_km(ref_lat, ref_lng, base.location_lat, base.location_lng)
        )
        items.append(
            ListingFeedItem(
                **base.model_dump(),
                match_score=ev.match_score if ev else None,
                estimated_cash_delta_grosze=ev.estimated_cash_delta_grosze if ev else None,
                cash_payer_hint=ev.cash_payer_hint if ev else CashPayer.NONE,
                distance_km=dist,
                score_breakdown=ev.score_breakdown if ev else None,
            )
        )
    return items


def search_listings(
    db: Session,
    *,
    current_user: User | None,
    q: str | None = None,
    account_type: AccountType | None = None,
    listing_type: ListingType | None = None,
    part_category: PartCategory | None = None,
    condition: PartCondition | None = None,
    settlement_mode: SettlementMode | None = None,
    vehicle_make_id: int | None = None,
    year: int | None = None,
    urgency_mode: UrgencyMode | None = None,
    fulfillment_mode: FulfillmentMode | None = None,
    max_distance_km: float | None = None,
    lat: float | None = None,
    lng: float | None = None,
    exclude_mine: bool = False,
    sort: ListingSort = ListingSort.NEWEST,
    pagination: PaginationParams,
) -> ListingFeedResponse:
    expire_urgent_listings(db)

    query = (
        db.query(Listing)
        .join(User, User.id == Listing.author_id)
        .filter(Listing.status == ListingStatus.ACTIVE.value, User.is_active.is_(True))
    )
    query = _apply_filters(
        query,
        current_user=current_user,
        account_type=account_type,
        listing_type=listing_type,
        part_category=part_category,
        condition=condition,
        settlement_mode=settlement_mode,
        vehicle_make_id=vehicle_make_id,
        year=year,
        urgency_mode=urgency_mode,
        fulfillment_mode=fulfillment_mode,
        exclude_mine=exclude_mine,
    )
    query = _apply_text_search(query, db, q)

    ref_lat = lat if lat is not None else (current_user.location_lat if current_user else None)
    ref_lng = lng if lng is not None else (current_user.location_lng if current_user else None)

    need_full_python_pass = max_distance_km is not None or sort in (
        ListingSort.DISTANCE,
        ListingSort.MATCH,
    )

    if not need_full_python_pass:
        if sort == ListingSort.URGENT_FIRST:
            query = query.order_by(
                (Listing.urgency_mode == UrgencyMode.URGENT.value).desc(),
                Listing.available_until.asc().nullslast(),
                Listing.created_at.desc(),
                Listing.id.desc(),
            )
        else:
            query = query.order_by(Listing.created_at.desc(), Listing.id.desc())

        total = query.count()
        page_rows = query.offset(pagination.offset).limit(pagination.page_size).all()
        hydrated = hydrate_listings(db, page_rows)
        evals = (
            batch_evaluate_listings(db, current_user, page_rows, ref_lat, ref_lng)
            if current_user is not None
            else {}
        )
        items = _merge_feed_items(hydrated, evals, ref_lat, ref_lng)
        return ListingFeedResponse(
            items=items,
            total=total,
            page=pagination.page,
            page_size=pagination.page_size,
        )

    candidates = query.order_by(Listing.created_at.desc(), Listing.id.desc()).all()
    filtered_rows: list[Listing] = []
    distances: dict[int, float | None] = {}

    for row in candidates:
        dist = haversine_km(ref_lat, ref_lng, row.location_lat, row.location_lng)
        distances[row.id] = dist
        if max_distance_km is not None and ref_lat is not None and ref_lng is not None:
            supports_shipping = row.fulfillment_mode in (
                FulfillmentMode.SHIPPING.value,
                FulfillmentMode.BOTH.value,
            )
            if not supports_shipping and (dist is None or dist > max_distance_km):
                continue
        filtered_rows.append(row)

    evals: dict[int, ListingMatchEvaluation] = {}
    if sort == ListingSort.MATCH:
        if current_user is not None:
            evals = batch_evaluate_listings(db, current_user, filtered_rows, ref_lat, ref_lng)
        filtered_rows.sort(
            key=lambda r: (
                -(evals[r.id].match_score if r.id in evals else -1),
                r.urgency_mode != UrgencyMode.URGENT.value,
                -to_utc(r.created_at).timestamp(),
                -r.id,
            )
        )
    elif sort == ListingSort.DISTANCE:
        filtered_rows.sort(
            key=lambda r: (
                distances.get(r.id) is None,
                distances.get(r.id) if distances.get(r.id) is not None else float("inf"),
                -to_utc(r.created_at).timestamp(),
            )
        )
    elif sort == ListingSort.URGENT_FIRST:
        filtered_rows.sort(
            key=lambda r: (
                r.urgency_mode != UrgencyMode.URGENT.value,
                r.available_until is None,
                to_utc(r.available_until).timestamp() if r.available_until else float("inf"),
                -to_utc(r.created_at).timestamp(),
                -r.id,
            )
        )

    total = len(filtered_rows)
    page_rows = filtered_rows[pagination.offset : pagination.offset + pagination.page_size]
    if sort != ListingSort.MATCH and current_user is not None:
        evals = batch_evaluate_listings(db, current_user, page_rows, ref_lat, ref_lng)

    hydrated = hydrate_listings(db, page_rows)
    items = _merge_feed_items(hydrated, evals, ref_lat, ref_lng)
    return ListingFeedResponse(
        items=items,
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )
