import math
import re
from collections import Counter
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.core.enums import (
    BusinessSegment,
    CashPayer,
    FulfillmentMode,
    ListingStatus,
    ListingType,
    PartCategory,
    SettlementMode,
    UrgencyMode,
    VerificationStatus,
    WantType,
)
from app.core.geo import format_grosze_pln, haversine_km
from app.core.time import to_utc, utcnow
from app.modules.identity.models import (
    User,
    UserBrandSpecialization,
    UserBusinessSegment,
    UserCapability,
    UserPartSpecialization,
    UserVehicle,
)
from app.modules.listings.models import Listing, ListingOemRef, ListingWant, VehicleMake
from app.modules.matching.schemas import ListingMatchEvaluation, ScoreBreakdown

_PART_CATEGORY_PL = {
    PartCategory.TURBOCHARGER.value: "Turbosprężarki",
    PartCategory.INJECTOR.value: "Wtryskiwacze i pompy",
    PartCategory.ALTERNATOR.value: "Alternatory",
    PartCategory.STARTER.value: "Rozruszniki",
    PartCategory.STEERING_RACK.value: "Układ kierowniczy (maglownice)",
    PartCategory.DPF_FAP.value: "Filtry DPF / FAP i wydech",
    PartCategory.ECU_ELECTRONICS.value: "Sterowniki ECU i elektronika",
    PartCategory.BRAKE_CALIPER.value: "Układ hamulcowy i zaciski",
    PartCategory.GEARBOX.value: "Skrzynie biegów i napęd",
    PartCategory.AC_COMPRESSOR.value: "Klimatyzacja i chłodzenie",
    PartCategory.ENGINE_COMPONENT.value: "Silnik i osprzęt",
    PartCategory.BODY_LIGHTING.value: "Karoseria i oświetlenie",
    PartCategory.SUSPENSION.value: "Zawieszenie i półosie",
    PartCategory.WHEELS_TIRES.value: "Koła, felgi i opony",
    PartCategory.INTERIOR.value: "Wnętrze i wyposażenie",
}


@dataclass(slots=True)
class _UserMatchProfile:
    cap_ids: set[int]
    brand_ids: set[int]
    supports_all_brands: bool
    part_categories: set[str]
    business_segments: set[str]
    vehicles: list[tuple[UserVehicle, str]]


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


def _time_window_compatibility(target: Listing, own: Listing | None) -> int:
    """Compute urgency/window compatibility component (0..5)."""
    if target.urgency_mode != UrgencyMode.URGENT.value:
        return 4 if (own and own.urgency_mode == UrgencyMode.URGENT.value) else 5

    now = utcnow()
    t_until = to_utc(target.available_until)
    if t_until is None or t_until <= now:
        return 0
    t_from = to_utc(target.available_from) or now

    if own and own.urgency_mode == UrgencyMode.URGENT.value and own.available_until is not None:
        o_until = to_utc(own.available_until) or now
        o_from = to_utc(own.available_from) or now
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
        elif (
            want.want_type == WantType.PART_CATEGORY.value
            and want.part_category
            and offered_category
            and want.part_category == offered_category
        ):
            match_ratio = 0.85
            reasons.append(f"Zgodna kategoria: {want.part_category}")
        elif (
            want.want_type == WantType.CAPABILITY.value
            and want.capability_id
            and want.capability_id in offered_capability_ids
        ):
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


def _score_value_balance(
    target: Listing, own_listing: Listing | None, reasons: list[str]
) -> tuple[int, int, CashPayer]:
    if target.settlement_mode == SettlementMode.CASH_ONLY.value:
        if target.estimated_value_grosze == 0:
            return 8, 0, CashPayer.NONE
        abs_delta = target.estimated_value_grosze
        reasons.append(f"Sprzedaż za gotówkę ({format_grosze_pln(abs_delta)})")
        return 10, abs_delta, CashPayer.PROPOSER

    if target.estimated_value_grosze == 0 or (
        own_listing is not None and own_listing.estimated_value_grosze == 0
    ):
        return 8, 0, CashPayer.NONE

    if own_listing is None:
        abs_delta = target.estimated_value_grosze
        payer_hint = CashPayer.PROPOSER if abs_delta > 0 else CashPayer.NONE
        pts = 9 if target.settlement_mode == SettlementMode.BARTER_WITH_CASH.value else 5
        return pts, abs_delta, payer_hint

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
        pts = max(0, min(15, round(15 * max(0.0, 1.0 - ratio_diff * 1.5))))
        if abs_delta == 0:
            reasons.append("Równa wartość wymiany barterowej")
        return pts, abs_delta, payer_hint

    if abs_delta == 0:
        reasons.append("Idealny bilans wartości PLN")
        return 15, abs_delta, payer_hint
    if (
        target.max_cash_adjustment_grosze is not None
        and abs_delta <= target.max_cash_adjustment_grosze
    ):
        reasons.append(f"Dopłata w budżecie ({format_grosze_pln(abs_delta)})")
        return max(11, min(15, round(15 - 4 * ratio_diff))), abs_delta, payer_hint
    return max(2, min(14, round(14 * max(0.0, 1.0 - ratio_diff * 0.9)))), abs_delta, payer_hint


def _significant_tokens(text: str | None) -> set[str]:
    if not text:
        return set()
    return {tok for tok in re.findall(r"[a-z0-9]+", text.lower()) if len(tok) >= 2}


def _evaluate_garage_fit(
    vehicles: list[tuple[UserVehicle, str]], target: Listing
) -> tuple[float, str | None]:
    if not vehicles or target.vehicle_make_id is None:
        return 0.0, None

    target_model_engine = " ".join(
        filter(None, [target.model_name, target.engine_spec, target.title])
    )
    target_tokens = _significant_tokens(target_model_engine)

    best_bonus = 0.0
    best_reason: str | None = None
    for vehicle, make_name in vehicles:
        if vehicle.vehicle_make_id != target.vehicle_make_id:
            continue

        year_match = (target.year_from is None or target.year_from <= vehicle.year) and (
            target.year_to is None or target.year_to >= vehicle.year
        )
        if not year_match:
            bonus = 0.08
            reason = f"Ta sama marka co Twoje auto ({make_name})"
        else:
            veh_text = " ".join(filter(None, [vehicle.model_name, vehicle.engine_spec]))
            veh_tokens = _significant_tokens(veh_text)
            model_engine_match = bool(veh_tokens & target_tokens) or (
                bool(veh_text)
                and bool(target_model_engine)
                and _lexical_similarity(veh_text, target_model_engine) >= 0.22
            )
            bonus = 0.32 if model_engine_match else 0.20
            reason = f"Pasuje do Twojego auta: {make_name} {vehicle.model_name} ({vehicle.year})"

        if bonus > best_bonus:
            best_bonus = bonus
            best_reason = reason

    return best_bonus, best_reason


def _score_pair(
    *,
    user: User,
    profile: _UserMatchProfile,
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
        offered_capability_ids=profile.cap_ids,
        offered_text=own_text,
    )
    reasons.extend(forward_reasons)

    target_text = f"{target.title} {target.description} {target.oem_normalized or ''}"

    brand_bonus = 0.0
    if target.vehicle_make_id and target.vehicle_make_id in profile.brand_ids:
        brand_bonus = 0.15
        reasons.append("Obsługiwana marka pojazdu")
    elif profile.supports_all_brands and target.vehicle_make_id is not None:
        brand_bonus = 0.08

    part_spec_bonus = 0.0
    if target.part_category in profile.part_categories:
        if (
            BusinessSegment.REMANUFACTURING.value in profile.business_segments
            and target.listing_type == ListingType.PART_CORE.value
        ):
            part_spec_bonus = 0.28
            reasons.append("Część do regeneracji w Twojej specjalizacji")
        else:
            part_spec_bonus = 0.20
            cat_label = _PART_CATEGORY_PL.get(target.part_category, target.part_category)
            reasons.append(f"Twoja specjalizacja: {cat_label}")

    garage_bonus, garage_reason = _evaluate_garage_fit(profile.vehicles, target)
    if garage_reason:
        reasons.append(garage_reason)

    profile_affinity = min(0.45, brand_bonus + part_spec_bonus + garage_bonus)
    lex_bonus = 0.15 * _lexical_similarity(target_text, own_text) if own_text else 0.0

    if not target_wants:
        oem_wants_raw = round(45 * min(1.0, 0.35 + profile_affinity * 1.45 + lex_bonus * 2))
    else:
        oem_wants_raw = round(
            45 * min(1.0, forward_ratio * 0.85 + profile_affinity * 0.65 + lex_bonus)
        )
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
            reverse_ratio = 0.5 if (brand_bonus > 0 or part_spec_bonus > 0) else 0.3

        if forward_ratio >= 0.7 and reverse_ratio >= 0.7:
            symmetry_score = 20
            reasons.append("Silne dopasowanie obustronne")
        else:
            symmetry_score = max(0, min(20, round(20 * ((forward_ratio + reverse_ratio) / 2))))
        reasons.extend(reverse_reasons[:1])
    else:
        if forward_ratio >= 0.7:
            symmetry_score = 12 if (part_spec_bonus >= 0.20 or garage_bonus >= 0.20) else 8
        elif garage_bonus >= 0.20 or part_spec_bonus >= 0.20:
            symmetry_score = 10
        elif brand_bonus > 0 or garage_bonus > 0:
            symmetry_score = 4
        else:
            symmetry_score = 0

    # 3. PLN value balance (0..15)
    value_balance_score, abs_delta, payer_hint = _score_value_balance(target, own_listing, reasons)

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
    is_business_verified = (
        target_author.verification_status == VerificationStatus.BUSINESS_VERIFIED.value
    )
    trust_pts = round(4 * (target_author.trust_score / 100.0)) + (1 if is_business_verified else 0)
    trust_score_component = max(0, min(5, trust_pts))
    if is_business_verified:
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


def _load_user_match_profile(db: Session, user_id: int) -> _UserMatchProfile:
    cap_ids = {
        uc.capability_id
        for uc in db.query(UserCapability)
        .filter(UserCapability.user_id == user_id, UserCapability.is_active.is_(True))
        .all()
    }
    brand_rows = (
        db.query(UserBrandSpecialization.vehicle_make_id, VehicleMake.code)
        .join(VehicleMake, VehicleMake.id == UserBrandSpecialization.vehicle_make_id)
        .filter(UserBrandSpecialization.user_id == user_id)
        .all()
    )
    brand_ids = {row[0] for row in brand_rows}
    supports_all_brands = any(row[1] == "UNIVERSAL" for row in brand_rows)
    part_categories = {
        ps.part_category
        for ps in db.query(UserPartSpecialization)
        .filter(UserPartSpecialization.user_id == user_id)
        .all()
    }
    business_segments = {
        bs.segment
        for bs in db.query(UserBusinessSegment)
        .filter(UserBusinessSegment.user_id == user_id)
        .all()
    }
    vehicles = (
        db.query(UserVehicle, VehicleMake.name)
        .join(VehicleMake, VehicleMake.id == UserVehicle.vehicle_make_id)
        .filter(UserVehicle.user_id == user_id)
        .all()
    )
    return _UserMatchProfile(
        cap_ids=cap_ids,
        brand_ids=brand_ids,
        supports_all_brands=supports_all_brands,
        part_categories=part_categories,
        business_segments=business_segments,
        vehicles=vehicles,
    )


def compute_match_for_user_and_listing(
    db: Session,
    user: User,
    target_listing: Listing,
    reference_listing_id: int | None = None,
) -> ListingMatchEvaluation:
    """Compute bilateral match score between an authenticated user and a target listing."""
    profile = _load_user_match_profile(db, user.id)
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
            own_refs_map[ref.listing_id].append(ref)
        for want in db.query(ListingWant).filter(ListingWant.listing_id.in_(own_ids)).all():
            own_wants_map[want.listing_id].append(want)

    candidates = own_listings if own_listings else [None]
    best_eval: ListingMatchEvaluation | None = None
    target_oems = _collect_oems(target_listing, target_refs)

    for own in candidates:
        own_oems = _collect_oems(own, own_refs_map.get(own.id, [])) if own else set()
        ev = _score_pair(
            user=user,
            profile=profile,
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


def batch_evaluate_listings(
    db: Session,
    user: User,
    target_listings: list[Listing],
    ref_lat: float | None,
    ref_lng: float | None,
) -> dict[int, ListingMatchEvaluation]:
    if not target_listings:
        return {}

    profile = _load_user_match_profile(db, user.id)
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
        refs_map[ref.listing_id].append(ref)
    for want in db.query(ListingWant).filter(ListingWant.listing_id.in_(all_ids)).all():
        wants_map[want.listing_id].append(want)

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
                profile=profile,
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
