from collections import defaultdict
from datetime import datetime, timezone
import math
from sqlalchemy.orm import Session

from core.config import settings
from db import models
from schemas.catalog import UserSkillResponse
from schemas.common import LocationPayload, PartnerBoostResponse, ScoreBreakdownResponse
from schemas.listings import ListingAuthorResponse, ListingFeedResponse, ListingItemOutput
from schemas.matches import AutoIncludedSkillOutput


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, l1, p2, l2 = map(math.radians, (lat1, lng1, lat2, lng2))
    d_lat = p2 - p1
    d_lng = l2 - l1
    a = math.sin(d_lat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(d_lng / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 1)


def format_qty(quantity: float, unit: str) -> str:
    if unit == "Dla wszystkich":
        return unit
    qty_label = str(int(quantity)) if quantity == int(quantity) else str(round(quantity, 2))
    return f"{qty_label} {unit}".strip()


def format_window_dt(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return dt.strftime("%d.%m, %H:%M")


def get_active_boosts_map(db: Session) -> dict[int, models.SponsoredBoost]:
    now = datetime.now(timezone.utc)
    boosts = (
        db.query(models.SponsoredBoost)
        .filter(
            models.SponsoredBoost.starts_at <= now,
            models.SponsoredBoost.ends_at >= now,
        )
        .all()
    )
    result: dict[int, models.SponsoredBoost] = {}
    for boost in boosts:
        prev = result.get(boost.item_id)
        if prev is None or boost.multiplier > prev.multiplier:
            result[boost.item_id] = boost
    return result


def load_listing_items_map(
    db: Session,
    listing_ids: list[int] | set[int],
) -> dict[int, list[tuple[models.ListingItem, models.CatalogItem]]]:
    if not listing_ids:
        return {}
    rows = (
        db.query(models.ListingItem, models.CatalogItem)
        .join(models.CatalogItem, models.ListingItem.item_id == models.CatalogItem.id)
        .filter(models.ListingItem.listing_id.in_(listing_ids))
        .all()
    )
    grouped: dict[int, list[tuple[models.ListingItem, models.CatalogItem]]] = defaultdict(list)
    for li, cat in rows:
        grouped[li.listing_id].append((li, cat))
    return dict(grouped)


def compute_listing_data(
    db: Session,
    listing: models.Listing,
    author: models.User,
    viewer: models.User | None,
    viewer_skills: list[UserSkillResponse],
    active_boosts_by_item: dict[int, models.SponsoredBoost],
    item_rows: list[tuple[models.ListingItem, models.CatalogItem]] | None = None,
    offered_items_override: list[tuple[models.CatalogItem, float]] | None = None,
    xp_awarded: int = 0,
) -> tuple[ListingFeedResponse, list[AutoIncludedSkillOutput]]:
    if item_rows is None:
        item_rows = load_listing_items_map(db, [listing.id]).get(listing.id, [])

    offering: list[ListingItemOutput] = []
    wanting: list[ListingItemOutput] = []
    wanting_ids: set[int] = set()
    listing_item_ids: list[int] = []
    base_items_points = 0.0

    for li, cat in item_rows:
        listing_item_ids.append(cat.id)
        unit = li.unit or cat.default_unit
        entry = ListingItemOutput(
            id=cat.id,
            name=cat.name,
            quantity=format_qty(li.quantity, unit),
            quantity_value=li.quantity,
            unit=unit,
            type=cat.type,
            weight=li.weight,
        )
        if li.side == "OFFER":
            offering.append(entry)
            base_items_points += min(cat.base_market_points * li.quantity * 0.15, 35)
        else:
            wanting.append(entry)
            wanting_ids.add(cat.id)
            base_items_points += min(cat.base_market_points * li.quantity * 0.1 * li.weight, 25)

    if offered_items_override is not None:
        items_points_raw = 0.0
        for cat, qty in offered_items_override:
            base = cat.base_market_points * max(1.0, qty)
            items_points_raw += min(base, 80.0) if cat.id in wanting_ids else min(base * 0.25, 30.0)
        items_points = round(items_points_raw)
    else:
        items_points = max(15, min(60, round(base_items_points)))

    passive_skills_points = 0
    matched_skills: list[str] = []
    auto_included_skills: list[AutoIncludedSkillOutput] = []

    for skill in viewer_skills:
        if not skill.is_active or skill.catalog_item_id not in wanting_ids:
            continue
        pts = round(skill.base_market_points * skill.proficiency_level * settings.skill_weight_alpha)
        passive_skills_points += pts
        matched_skills.append(f"{skill.name} (poziom {skill.proficiency_level}/5)")
        auto_included_skills.append(
            AutoIncludedSkillOutput(
                catalog_item_id=skill.catalog_item_id,
                name=skill.name,
                proficiency_level=skill.proficiency_level,
                points=pts,
            )
        )

    matched_boost: models.SponsoredBoost | None = None
    for item_id in listing_item_ids:
        boost = active_boosts_by_item.get(item_id)
        if boost and (matched_boost is None or boost.multiplier > matched_boost.multiplier):
            matched_boost = boost

    partner_boost = None
    multiplier = 1.0
    if matched_boost:
        multiplier = matched_boost.multiplier
        partner_boost = PartnerBoostResponse(
            is_sponsored=True,
            sponsor_name=matched_boost.sponsor_name,
            point_multiplier=matched_boost.multiplier,
            label="Wartość wspierana przez partnera",
        )

    viewer_lat = viewer.location_lat if viewer else settings.default_location_lat
    viewer_lng = viewer.location_lng if viewer else settings.default_location_lng
    distance_km = haversine_km(viewer_lat, viewer_lng, listing.location_lat, listing.location_lng)

    time_factor = 1.0 if listing.time_mode == "FLEXIBLE" else 0.95
    geo_factor = round(max(0.7, 1.0 - min(distance_km, 30.0) * 0.01), 2)

    subtotal = items_points + passive_skills_points
    sponsor_bonus = round(subtotal * (multiplier - 1.0)) if multiplier > 1.0 else 0
    match_score = max(0, round((subtotal + sponsor_bonus) * time_factor * geo_factor))
    effective_status = listing.status or ("ACTIVE" if listing.active else "PAUSED")

    listing_out = ListingFeedResponse(
        id=listing.id,
        user_id=listing.user_id,
        title=listing.title,
        description=listing.description,
        pillar=listing.pillar,
        status=effective_status,
        location=LocationPayload(
            label=listing.location_label,
            lat=listing.location_lat,
            lng=listing.location_lng,
        ),
        author=ListingAuthorResponse(
            id=author.id,
            name=author.name or author.email,
            reputation_score=author.reputation_score,
            distance_km=distance_km,
            level=author.level,
            xp=author.xp,
        ),
        availability_mode=listing.time_mode,
        time_mode=listing.time_mode,
        available_from=format_window_dt(listing.starts_at),
        available_until=format_window_dt(listing.ends_at),
        available_from_iso=listing.starts_at,
        available_until_iso=listing.ends_at,
        starts_at=listing.starts_at,
        ends_at=listing.ends_at,
        active=listing.active,
        offering=offering,
        wanting=wanting,
        partner_boost=partner_boost,
        match_score=match_score,
        score_breakdown=ScoreBreakdownResponse(
            items_points=items_points,
            passive_skills_points=passive_skills_points,
            sponsor_bonus=sponsor_bonus,
            time_factor=time_factor,
            geo_factor=geo_factor,
            matched_skills=matched_skills,
        ),
        xp_awarded=xp_awarded,
    )
    return listing_out, auto_included_skills
