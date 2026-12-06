import math
from collections import Counter
from datetime import UTC, datetime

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
    VerificationStatus,
    WantType,
)
from app.core.geo import format_grosze_pln, haversine_km, normalize_oem
from app.core.pagination import PaginationParams
from app.modules.identity.models import User, UserBrandSpecialization, UserCapability
from app.modules.listings.models import Listing, ListingOemRef, ListingWant
from app.modules.listings.schemas import ListingResponse
from app.modules.listings.service import expire_urgent_listings, hydrate_listings
from app.modules.matching.schemas import (
    ListingFeedItem,
    ListingFeedResponse,
    ListingMatchEvaluation,
    ScoreBreakdown,
)


def _char_ngram_vector(text: str) -> Counter[str]:
    cleaned = f" {text.lower().strip()} "
    vec: Counter[str] = Counter()
    for n in (3, 4):
        if len(cleaned) < n:
            continue
        for idx in range(len(cleaned) - n + 1):
            vec[cleaned[idx : idx + n]] += 1
    return vec


def _lexical_similarity(a: str, b: str) -> float:
    va = _char_ngram_vector(a)
    vb = _char_ngram_vector(b)
    if not va or not vb:
        return 0.0
    dot = sum(va[k] * vb[k] for k in va.keys() & vb.keys())
    norm_a = math.sqrt(sum(v * v for v in va.values()))
    norm_b = math.sqrt(sum(v * v for v in vb.values()))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def _to_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _time_window_compatibility(target: Listing, own: Listing | None) -> int:
    """Compute urgency/window compatibility component (0..5)."""
    if target.urgency_mode != UrgencyMode.URGENT.value:
        if own and own.urgency_mode == UrgencyMode.URGENT.value:
            return 4
        return 5

    now = datetime.now(UTC)
    t_until = _to_utc(target.available_until)
    if t_until is None or t_until <= now:
        return 0
    t_from = _to_utc(target.available_from) or now

    if own and own.urgency_mode == UrgencyMode.URGENT.value and own.available_until is not None:
        o_until = _to_utc(own.available_until) or now
        o_from = _to_utc(own.available_from) or now
        overlap = (min(t_until, o_until) - max(t_from, o_from)).total_seconds()
        shortest = min((t_until - t_from).total_seconds(), (o_until - o_from).total_seconds())
        if overlap <= 0 or shortest <= 0:
            return 0
        return max(1, min(5, round(5 * (overlap / shortest))))
    return 4


def _collect_oems(listing: Listing, refs: list[ListingOemRef]) -> set[str]:
    oems: set[str] = set()
    if listing.oem_normalized:
        oems.add(listing.oem_normalized)
    for ref in refs:
        if ref.oem_normalized:
            oems.add(ref.oem_normalized)
    return oems


def _wants_satisfied_score(
    wants: list[ListingWant],
    offered_oems: set[str],
    offered_category: str | None,
    offered_capability_ids: set[int],
    offered_text: str,
) -> tuple[float, list[str]]:
    """Return ratio 0..1 of how well offered goods/capabilities satisfy target wants."""
    if not wants:
        return 0.45, []

    best_score = 0.0
    reasons: list[str] = []
    for want in wants:
        weight = min(2.0, float(want.priority_weight or 1.0))
        match_ratio = 0.0
        if want.want_type == WantType.OEM.value and want.oem_normalized:
            if want.oem_normalized in offered_oems:
                match_ratio = 1.0
                reasons.append(f"Zgodny numer OEM: {want.oem_normalized}")
            elif any(want.oem_normalized in o or o in want.oem_normalized for o in offered_oems):
                match_ratio = 0.7
                reasons.append(f"Zbliżony numer OEM: {want.oem_normalized}")
        elif want.want_type == WantType.PART_CATEGORY.value and want.part_category:
            if offered_category and want.part_category == offered_category:
                match_ratio = 0.85
                reasons.append(f"Zgodna kategoria: {want.part_category}")
        elif want.want_type == WantType.CAPABILITY.value and want.capability_id:
            if want.capability_id in offered_capability_ids:
                match_ratio = 0.9
                reasons.append("Zgodna specjalizacja warsztatowa")

        if match_ratio == 0.0 and want.notes and offered_text:
            lex = _lexical_similarity(want.notes, offered_text)
            if lex >= 0.2:
                match_ratio = min(0.5, lex)

        weighted = min(1.0, match_ratio * (0.85 + 0.15 * weight))
        if weighted > best_score:
            best_score = weighted

    return best_score, reasons


def _score_pair(
    *,
    user: User,
    user_cap_ids: set[int],
    user_brand_ids: set[int],
    target: Listing,
    target_author: User,
    target_oems: set[str],
    target_wants: list[ListingWant],
    own_listing: Listing | None,
    own_oems: set[str],
    own_wants: list[ListingWant],
    ref_lat: float | None,
    ref_lng: float | None,
) -> ListingMatchEvaluation:
    reasons: list[str] = []

    # 1. OEM / category / wants (0..45)
    own_text = f"{own_listing.title} {own_listing.description}" if own_listing else (user.bio or "")
    forward_ratio, forward_reasons = _wants_satisfied_score(
        target_wants,
        offered_oems=own_oems,
        offered_category=own_listing.part_category if own_listing else None,
        offered_capability_ids=user_cap_ids,
        offered_text=own_text,
    )
    reasons.extend(forward_reasons)

    target_text = f"{target.title} {target.description} {target.oem_normalized or ''}"
    brand_bonus = (
        0.15 if (target.vehicle_make_id and target.vehicle_make_id in user_brand_ids) else 0.0
    )
    if brand_bonus > 0:
        reasons.append("Specjalizacja w marce pojazdu")

    lex_bonus = 0.0
    if own_text:
        lex_bonus = 0.15 * _lexical_similarity(target_text, own_text)

    if not target_wants:
        # Without explicit wants, combine brand alignment, text similarity, and own wants
        oem_wants_raw = round(45 * min(1.0, 0.4 + brand_bonus * 2 + lex_bonus * 2))
    else:
        oem_wants_raw = round(45 * min(1.0, forward_ratio * 0.88 + brand_bonus + lex_bonus))
    oem_and_wants_score = max(0, min(45, oem_wants_raw))

    # 2. Bilateral symmetry (0..20)
    if own_listing is not None:
        reverse_ratio, reverse_reasons = _wants_satisfied_score(
            own_wants,
            offered_oems=target_oems,
            offered_category=target.part_category,
            offered_capability_ids=set(),
            offered_text=target_text,
        )
        if not own_wants and target_wants:
            reverse_ratio = 0.45 if forward_ratio > 0 else 0.25
        elif not own_wants and not target_wants:
            reverse_ratio = 0.5 if brand_bonus > 0 else 0.3

        if forward_ratio >= 0.7 and reverse_ratio >= 0.7:
            symmetry_score = 20
            reasons.append("Silne dopasowanie obustronne")
        else:
            symmetry_score = max(0, min(20, round(20 * ((forward_ratio + reverse_ratio) / 2))))
        reasons.extend(reverse_reasons[:1])
    else:
        symmetry_score = 8 if forward_ratio >= 0.7 else (4 if brand_bonus > 0 else 0)

    # 3. PLN value balance (0..15)
    if own_listing is not None:
        delta = target.estimated_value_grosze - own_listing.estimated_value_grosze
        abs_delta = abs(delta)
        payer_hint = (
            CashPayer.PROPOSER
            if delta > 0
            else (CashPayer.LISTING_AUTHOR if delta < 0 else CashPayer.NONE)
        )
        max_val = max(target.estimated_value_grosze, own_listing.estimated_value_grosze, 1)
        ratio_diff = abs_delta / max_val

        both_barter_only = (
            target.settlement_mode == SettlementMode.BARTER_ONLY.value
            or own_listing.settlement_mode == SettlementMode.BARTER_ONLY.value
        )
        if both_barter_only:
            value_balance_score = max(0, min(15, round(15 * max(0.0, 1.0 - ratio_diff * 1.5))))
            if abs_delta == 0:
                reasons.append("Równa wartość wymiany barterowej")
        else:
            if abs_delta == 0:
                value_balance_score = 15
                reasons.append("Idealny bilans wartości PLN")
            elif (
                target.max_cash_adjustment_grosze is not None
                and abs_delta <= target.max_cash_adjustment_grosze
            ):
                value_balance_score = max(11, min(15, round(15 - 4 * ratio_diff)))
                reasons.append(f"Dopłata w budżecie ({format_grosze_pln(abs_delta)})")
            else:
                value_balance_score = max(2, min(14, round(14 * max(0.0, 1.0 - ratio_diff * 0.9))))
    else:
        abs_delta = target.estimated_value_grosze
        payer_hint = CashPayer.PROPOSER if abs_delta > 0 else CashPayer.NONE
        value_balance_score = (
            9 if target.settlement_mode == SettlementMode.BARTER_WITH_CASH.value else 5
        )

    # 4. Logistics and urgency (0..15)
    dist_km = haversine_km(ref_lat, ref_lng, target.location_lat, target.location_lng)
    shipping_compatible = target.fulfillment_mode in (
        FulfillmentMode.SHIPPING.value,
        FulfillmentMode.BOTH.value,
    ) and (
        user.supports_shipping
        or (
            own_listing is not None
            and own_listing.fulfillment_mode
            in (FulfillmentMode.SHIPPING.value, FulfillmentMode.BOTH.value)
        )
    )
    if shipping_compatible:
        logistics_pts = 10
        reasons.append("Możliwa wysyłka kurierska")
    elif dist_km is None:
        logistics_pts = 7
    else:
        radius = max(user.service_radius_km or 50, 1)
        if dist_km <= radius:
            logistics_pts = max(7, min(10, round(10 * (1.0 - 0.3 * (dist_km / radius)))))
            reasons.append(f"Lokalnie: {dist_km:.1f} km")
        else:
            over_ratio = min(1.0, (dist_km - radius) / max(radius * 2, 50))
            logistics_pts = max(0, round(6 * (1.0 - over_ratio)))

    urgency_pts = _time_window_compatibility(target, own_listing)
    logistics_urgency_score = max(0, min(15, logistics_pts + urgency_pts))

    # 5. Counterparty trust (0..5)
    trust_pts = round(4 * (target_author.trust_score / 100.0)) + (
        1 if target_author.verification_status == VerificationStatus.BUSINESS_VERIFIED.value else 0
    )
    trust_score_component = max(0, min(5, trust_pts))
    if target_author.verification_status == VerificationStatus.BUSINESS_VERIFIED.value:
        reasons.append("Zweryfikowany warsztat (NIP)")

    total = max(
        0,
        min(
            100,
            oem_and_wants_score
            + symmetry_score
            + value_balance_score
            + logistics_urgency_score
            + trust_score_component,
        ),
    )

    return ListingMatchEvaluation(
        match_score=total,
        estimated_cash_delta_grosze=abs_delta,
        cash_payer_hint=payer_hint,
        distance_km=dist_km,
        score_breakdown=ScoreBreakdown(
            oem_and_wants_score=oem_and_wants_score,
            symmetry_score=symmetry_score,
            value_balance_score=value_balance_score,
            logistics_urgency_score=logistics_urgency_score,
            trust_score_component=trust_score_component,
            matched_own_listing_id=own_listing.id if own_listing else None,
            reasons=list(dict.fromkeys(reasons))[:5],
        ),
    )


def compute_match_for_user_and_listing(
    db: Session,
    user: User,
    target_listing: Listing,
    reference_listing_id: int | None = None,
) -> ListingMatchEvaluation:
    """Compute bilateral match score between an authenticated user and a target listing."""
    user_cap_ids = {
        uc.capability_id
        for uc in db.query(UserCapability)
        .filter(UserCapability.user_id == user.id, UserCapability.is_active.is_(True))
        .all()
    }
    user_brand_ids = {
        ub.vehicle_make_id
        for ub in db.query(UserBrandSpecialization)
        .filter(UserBrandSpecialization.user_id == user.id)
        .all()
    }
    target_author = db.query(User).filter(User.id == target_listing.author_id).first() or user
    target_refs = (
        db.query(ListingOemRef).filter(ListingOemRef.listing_id == target_listing.id).all()
    )
    target_wants = db.query(ListingWant).filter(ListingWant.listing_id == target_listing.id).all()

    own_query = db.query(Listing).filter(
        Listing.author_id == user.id,
        Listing.status == ListingStatus.ACTIVE.value,
        Listing.id != target_listing.id,
    )
    if reference_listing_id is not None:
        own_query = own_query.filter(Listing.id == reference_listing_id)
    own_listings = own_query.all()

    own_ids = [o.id for o in own_listings]
    own_refs_map: dict[int, list[ListingOemRef]] = {oid: [] for oid in own_ids}
    own_wants_map: dict[int, list[ListingWant]] = {oid: [] for oid in own_ids}
    if own_ids:
        for ref in db.query(ListingOemRef).filter(ListingOemRef.listing_id.in_(own_ids)).all():
            own_refs_map.setdefault(ref.listing_id, []).append(ref)
        for want in db.query(ListingWant).filter(ListingWant.listing_id.in_(own_ids)).all():
            own_wants_map.setdefault(want.listing_id, []).append(want)

    candidates = own_listings if own_listings else [None]
    best_eval: ListingMatchEvaluation | None = None
    target_oems = _collect_oems(target_listing, target_refs)

    for own in candidates:
        own_oems = _collect_oems(own, own_refs_map.get(own.id, [])) if own else set()
        ev = _score_pair(
            user=user,
            user_cap_ids=user_cap_ids,
            user_brand_ids=user_brand_ids,
            target=target_listing,
            target_author=target_author,
            target_oems=target_oems,
            target_wants=target_wants,
            own_listing=own,
            own_oems=own_oems,
            own_wants=own_wants_map.get(own.id, []) if own else [],
            ref_lat=user.location_lat,
            ref_lng=user.location_lng,
        )
        if best_eval is None or ev.match_score > best_eval.match_score:
            best_eval = ev

    assert best_eval is not None
    return best_eval


def _batch_evaluate_listings(
    db: Session,
    user: User,
    target_listings: list[Listing],
    ref_lat: float | None,
    ref_lng: float | None,
) -> dict[int, ListingMatchEvaluation]:
    if not target_listings:
        return {}

    user_cap_ids = {
        uc.capability_id
        for uc in db.query(UserCapability)
        .filter(UserCapability.user_id == user.id, UserCapability.is_active.is_(True))
        .all()
    }
    user_brand_ids = {
        ub.vehicle_make_id
        for ub in db.query(UserBrandSpecialization)
        .filter(UserBrandSpecialization.user_id == user.id)
        .all()
    }
    own_listings = (
        db.query(Listing)
        .filter(Listing.author_id == user.id, Listing.status == ListingStatus.ACTIVE.value)
        .all()
    )

    all_ids = list({lst.id for lst in target_listings} | {own.id for own in own_listings})
    author_ids = list({lst.author_id for lst in target_listings})
    authors = {u.id: u for u in db.query(User).filter(User.id.in_(author_ids)).all()}

    refs_map: dict[int, list[ListingOemRef]] = {lid: [] for lid in all_ids}
    wants_map: dict[int, list[ListingWant]] = {lid: [] for lid in all_ids}
    for ref in db.query(ListingOemRef).filter(ListingOemRef.listing_id.in_(all_ids)).all():
        refs_map.setdefault(ref.listing_id, []).append(ref)
    for want in db.query(ListingWant).filter(ListingWant.listing_id.in_(all_ids)).all():
        wants_map.setdefault(want.listing_id, []).append(want)

    candidates = own_listings if own_listings else [None]
    evaluations: dict[int, ListingMatchEvaluation] = {}
    for target in target_listings:
        if target.author_id == user.id:
            continue
        target_oems = _collect_oems(target, refs_map.get(target.id, []))
        target_wants = wants_map.get(target.id, [])
        target_author = authors[target.author_id]
        best_eval: ListingMatchEvaluation | None = None
        for own in candidates:
            own_oems = _collect_oems(own, refs_map.get(own.id, [])) if own else set()
            ev = _score_pair(
                user=user,
                user_cap_ids=user_cap_ids,
                user_brand_ids=user_brand_ids,
                target=target,
                target_author=target_author,
                target_oems=target_oems,
                target_wants=target_wants,
                own_listing=own,
                own_oems=own_oems,
                own_wants=wants_map.get(own.id, []) if own else [],
                ref_lat=ref_lat,
                ref_lng=ref_lng,
            )
            if best_eval is None or ev.match_score > best_eval.match_score:
                best_eval = ev
        if best_eval is not None:
            evaluations[target.id] = best_eval
    return evaluations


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

    if q and q.strip():
        q_text = q.strip()
        q_oem = normalize_oem(q_text)
        dialect_name = db.get_bind().dialect.name if db.get_bind() else "sqlite"

        text_filters = [
            Listing.title.ilike(f"%{q_text}%"),
            Listing.description.ilike(f"%{q_text}%"),
            Listing.model_name.ilike(f"%{q_text}%"),
            Listing.engine_spec.ilike(f"%{q_text}%"),
        ]
        if q_oem:
            text_filters.append(Listing.oem_normalized.ilike(f"%{q_oem}%"))
            text_filters.append(
                exists().where(
                    ListingOemRef.listing_id == Listing.id,
                    ListingOemRef.oem_normalized.ilike(f"%{q_oem}%"),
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

        query = query.filter(or_(*text_filters))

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
                Listing.available_until.asc(),
                Listing.created_at.desc(),
                Listing.id.desc(),
            )
        else:
            query = query.order_by(Listing.created_at.desc(), Listing.id.desc())

        total = query.count()
        page_rows = query.offset(pagination.offset).limit(pagination.page_size).all()
        hydrated = hydrate_listings(db, page_rows)
        evals = (
            _batch_evaluate_listings(db, current_user, page_rows, ref_lat, ref_lng)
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

    # Distance filter / MATCH or DISTANCE sort pass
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

    evals = (
        _batch_evaluate_listings(db, current_user, filtered_rows, ref_lat, ref_lng)
        if current_user is not None
        else {}
    )

    if sort == ListingSort.MATCH:
        filtered_rows.sort(
            key=lambda r: (
                -(evals[r.id].match_score if r.id in evals else -1),
                r.urgency_mode != UrgencyMode.URGENT.value,
                -r.created_at.timestamp(),
                -r.id,
            )
        )
    elif sort == ListingSort.DISTANCE:
        filtered_rows.sort(
            key=lambda r: (
                distances.get(r.id) is None,
                distances.get(r.id) if distances.get(r.id) is not None else float("inf"),
                -r.created_at.timestamp(),
            )
        )

    total = len(filtered_rows)
    page_rows = filtered_rows[pagination.offset : pagination.offset + pagination.page_size]
    hydrated = hydrate_listings(db, page_rows)
    items = _merge_feed_items(hydrated, evals, ref_lat, ref_lng)
    return ListingFeedResponse(
        items=items,
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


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
