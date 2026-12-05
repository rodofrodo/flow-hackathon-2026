import math
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from fastapi import Cookie, Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, text

import models
import schemas
from database import Base, SessionLocal, engine
from levels import (
    XP_REWARD_COMPLETE_LISTING,
    XP_REWARD_COMPLETE_MATCH,
    XP_REWARD_CREATE_LISTING,
    compute_level_info,
)
from seed import ensure_schema_columns, seed_initial_data

bearer_scheme = HTTPBearer(auto_error=False)
SKILL_WEIGHT_ALPHA = 0.22
TOKEN_PREFIX = "user_token_"


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def _not_expired():
    return or_(
        models.Listing.time_mode != "STRICT",
        models.Listing.ends_at.is_(None),
        models.Listing.ends_at > func.now(),
    )

def _extract_user_id_from_token(raw_token: str | None) -> int | None:
    if not raw_token or not raw_token.startswith(TOKEN_PREFIX):
        return None
    raw_id = raw_token.removeprefix(TOKEN_PREFIX)
    if not raw_id.isdigit():
        return None
    return int(raw_id)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    access_token_cookie: str | None = Cookie(default=None, alias="access_token"),
    db: Session = Depends(get_db),
) -> models.User | None:
    token = credentials.credentials if credentials else access_token_cookie
    user_id = _extract_user_id_from_token(token)
    if user_id is None:
        return None
    return db.query(models.User).filter(models.User.id == user_id).first()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    access_token_cookie: str | None = Cookie(default=None, alias="access_token"),
    db: Session = Depends(get_db),
) -> models.User:
    token = credentials.credentials if credentials else access_token_cookie
    user_id = _extract_user_id_from_token(token)
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Wymagane logowanie.",
        )

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Użytkownik nie istnieje.",
        )
    return user


def _user_to_response(user: models.User) -> schemas.UserResponse:
    level_info = compute_level_info(user.xp)
    return schemas.UserResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        username=user.username,
        bio=user.bio or "",
        avatar_url=user.avatar_url or "",
        community=user.community,
        is_producer=user.is_producer,
        location=schemas.LocationPayload(
            label=user.community,
            lat=user.location_lat,
            lng=user.location_lng,
        ),
        reputation_score=user.reputation_score,
        **level_info,
    )


def _auth_response(user: models.User, response: Response) -> schemas.AuthResponse:
    token = f"{TOKEN_PREFIX}{user.id}"
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        samesite="lax",
    )
    base = _user_to_response(user)
    return schemas.AuthResponse(
        **base.model_dump(),
        access_token=token,
        token_type="bearer",
        user_id=user.id,
    )


def _catalog_to_response(item: models.CatalogItem) -> schemas.CatalogItemResponse:
    return schemas.CatalogItemResponse(
        id=item.id,
        name=item.name,
        kind=item.kind,
        type=item.type,
        defaultUnit=item.default_unit,
        base_market_points=item.base_market_points,
    )


def _get_user_skills_list(db: Session, user_id: int) -> list[schemas.UserSkillResponse]:
    rows = (
        db.query(models.UserSkill, models.CatalogItem)
        .join(models.CatalogItem, models.UserSkill.item_id == models.CatalogItem.id)
        .filter(models.UserSkill.user_id == user_id)
        .all()
    )
    return [
        schemas.UserSkillResponse(
            catalog_item_id=cat.id,
            name=cat.name,
            kind=cat.kind,
            type=cat.type,
            defaultUnit=cat.default_unit,
            base_market_points=cat.base_market_points,
            proficiency_level=skill.proficiency_level,
            is_active=skill.is_active,
        )
        for skill, cat in rows
    ]


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, l1, p2, l2 = map(math.radians, (lat1, lng1, lat2, lng2))
    d_lat = p2 - p1
    d_lng = l2 - l1
    a = math.sin(d_lat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(d_lng / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 1)


def _format_qty(quantity: float, unit: str) -> str:
    if unit == "Dla wszystkich":
        return unit
    qty_label = str(int(quantity)) if quantity == int(quantity) else str(round(quantity, 2))
    return f"{qty_label} {unit}".strip()


def _format_window_dt(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return dt.strftime("%d.%m, %H:%M")


def _compute_listing_data(
    db: Session,
    listing: models.Listing,
    author: models.User,
    viewer: models.User | None,
    viewer_skills: list[schemas.UserSkillResponse],
    active_boosts_by_item: dict[int, models.SponsoredBoost],
    offered_items_override: list[tuple[models.CatalogItem, float]] | None = None,
    xp_awarded: int = 0,
) -> tuple[schemas.ListingFeedResponse, list[schemas.AutoIncludedSkillOutput]]:
    item_rows = (
        db.query(models.ListingItem, models.CatalogItem)
        .join(models.CatalogItem, models.ListingItem.item_id == models.CatalogItem.id)
        .filter(models.ListingItem.listing_id == listing.id)
        .all()
    )

    offering: list[schemas.ListingItemOutput] = []
    wanting: list[schemas.ListingItemOutput] = []
    wanting_ids: set[int] = set()
    listing_item_ids: list[int] = []
    base_items_points = 0.0

    for li, cat in item_rows:
        listing_item_ids.append(cat.id)
        unit = li.unit or cat.default_unit
        entry = schemas.ListingItemOutput(
            id=cat.id,
            name=cat.name,
            quantity=_format_qty(li.quantity, unit),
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
    auto_included_skills: list[schemas.AutoIncludedSkillOutput] = []

    for skill in viewer_skills:
        if not skill.is_active or skill.catalog_item_id not in wanting_ids:
            continue
        pts = round(skill.base_market_points * skill.proficiency_level * SKILL_WEIGHT_ALPHA)
        passive_skills_points += pts
        matched_skills.append(f"{skill.name} (poziom {skill.proficiency_level}/5)")
        auto_included_skills.append(
            schemas.AutoIncludedSkillOutput(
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
        partner_boost = schemas.PartnerBoostResponse(
            is_sponsored=True,
            sponsor_name=matched_boost.sponsor_name,
            point_multiplier=matched_boost.multiplier,
            label="Wartość wspierana przez partnera",
        )

    viewer_lat = viewer.location_lat if viewer else 50.2945
    viewer_lng = viewer.location_lng if viewer else 18.6714
    distance_km = _haversine_km(viewer_lat, viewer_lng, listing.location_lat, listing.location_lng)

    time_factor = 1.0 if listing.time_mode == "FLEXIBLE" else 0.95
    geo_factor = round(max(0.7, 1.0 - min(distance_km, 30.0) * 0.01), 2)

    subtotal = items_points + passive_skills_points
    sponsor_bonus = round(subtotal * (multiplier - 1.0)) if multiplier > 1.0 else 0
    match_score = max(0, round((subtotal + sponsor_bonus) * time_factor * geo_factor))
    effective_status = listing.status or ("ACTIVE" if listing.active else "PAUSED")

    listing_out = schemas.ListingFeedResponse(
        id=listing.id,
        user_id=listing.user_id,
        title=listing.title,
        description=listing.description,
        pillar=listing.pillar,
        status=effective_status,
        location=schemas.LocationPayload(
            label=listing.location_label,
            lat=listing.location_lat,
            lng=listing.location_lng,
        ),
        author=schemas.ListingAuthorResponse(
            id=author.id,
            name=author.name or author.email,
            reputation_score=author.reputation_score,
            distance_km=distance_km,
            level=author.level,
            xp=author.xp,
        ),
        availability_mode=listing.time_mode,
        time_mode=listing.time_mode,
        available_from=_format_window_dt(listing.starts_at),
        available_until=_format_window_dt(listing.ends_at),
        available_from_iso=listing.starts_at,
        available_until_iso=listing.ends_at,
        starts_at=listing.starts_at,
        ends_at=listing.ends_at,
        active=listing.active,
        offering=offering,
        wanting=wanting,
        partner_boost=partner_boost,
        match_score=match_score,
        score_breakdown=schemas.ScoreBreakdownResponse(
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


def _get_active_boosts_map(db: Session) -> dict[int, models.SponsoredBoost]:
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
    for b in boosts:
        prev = result.get(b.item_id)
        if prev is None or b.multiplier > prev.multiplier:
            result[b.item_id] = b
    return result


def _validate_catalog_items_dict(db: Session, item_ids: set[int]) -> dict[int, models.CatalogItem]:
    if not item_ids:
        return {}
    found_items = (
        db.query(models.CatalogItem)
        .filter(models.CatalogItem.id.in_(item_ids))
        .all()
    )
    by_id = {row.id: row for row in found_items}
    missing = item_ids - set(by_id.keys())
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Nieznane item_id w catalog_items: {sorted(missing)}",
        )
    return by_id


@app.get("/api/test-all")
def test_all(db: Session = Depends(get_db)):
    try:
        result = db.execute(text("SELECT 1")).scalar()
        return {
            "backend": "OK",
            "database": "OK" if result == 1 else "BŁĄD",
            "message": "Połączenie Backend + PostgreSQL działa!",
        }
    except Exception as e:
        return {"backend": "OK", "database": "BŁĄD", "error": str(e)}


@app.get("/")
def root():
    return {"status": "ok", "message": "API działa! Wejdź na /docs lub /api/test-all"}


# --- 1. AUTH & USER ---
@app.post(
    "/api/v1/auth/register",
    response_model=schemas.AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    data: schemas.RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    normalized_email = data.email.strip().lower()
    if db.query(models.User).filter(models.User.email == normalized_email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Użytkownik z takim e-mailem już istnieje.",
        )

    clean_username = data.username.strip() if data.username and data.username.strip() else None
    if clean_username and (
        db.query(models.User).filter(models.User.username == clean_username).first()
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Taka nazwa użytkownika jest już zajęta.",
        )

    _validate_catalog_items_dict(db, set(data.skill_ids))

    community = (
        (data.location.label.strip() if data.location and data.location.label else None)
        or (data.community.strip() if data.community and data.community.strip() else None)
        or "Gliwice"
    )
    lat = data.location.lat if data.location else 50.2945
    lng = data.location.lng if data.location else 18.6714
    display_name = (
        (data.full_name.strip() if data.full_name and data.full_name.strip() else None)
        or (data.name.strip() if data.name and data.name.strip() else None)
        or clean_username
        or normalized_email.split("@")[0]
    )

    user = models.User(
        email=normalized_email,
        password_hash=data.password,
        name=display_name,
        username=clean_username,
        community=community,
        location_lat=lat,
        location_lng=lng,
        is_producer=data.is_producer,
        reputation_score=5.0,
    )
    db.add(user)
    db.flush()

    for item_id in set(data.skill_ids):
        db.add(models.UserSkill(user_id=user.id, item_id=item_id))

    db.commit()
    db.refresh(user)
    return _auth_response(user, response)


@app.post("/api/v1/auth/login", response_model=schemas.AuthResponse)
def login(
    data: schemas.LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    identifier = (data.email or data.username or "").strip()
    normalized = identifier.lower()

    user = (
        db.query(models.User)
        .filter(
            or_(
                models.User.email == normalized,
                models.User.username == identifier,
            ),
            models.User.password_hash == data.password,
        )
        .first()
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Niepoprawny e-mail, nazwa użytkownika lub hasło.",
        )

    return _auth_response(user, response)


@app.post("/api/v1/auth/logout")
def logout(response: Response):
    response.delete_cookie("access_token")
    return {"status": "ok"}


@app.get("/api/v1/users/me", response_model=schemas.UserResponse)
def get_me(current_user: models.User = Depends(get_current_user)):
    return _user_to_response(current_user)


@app.put("/api/v1/users/me", response_model=schemas.UserResponse)
def update_me(
    data: schemas.UserUpdateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.name is not None and data.name.strip():
        current_user.name = data.name.strip()
    if data.username is not None and data.username.strip():
        clean_un = data.username.strip()
        existing = (
            db.query(models.User)
            .filter(models.User.username == clean_un, models.User.id != current_user.id)
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Taka nazwa użytkownika jest już zajęta.",
            )
        current_user.username = clean_un
    if data.bio is not None:
        current_user.bio = data.bio.strip()[:280]
    if data.avatar_url is not None:
        current_user.avatar_url = data.avatar_url
    if data.location is not None and data.location.label.strip():
        current_user.community = data.location.label.strip()
        current_user.location_lat = data.location.lat
        current_user.location_lng = data.location.lng

    db.commit()
    db.refresh(current_user)
    return _user_to_response(current_user)


# --- 2. CATALOG & USER SKILLS ---
@app.get("/api/v1/catalog-items", response_model=list[schemas.CatalogItemResponse])
def list_catalog_items(
    type: str | None = Query(default=None),
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(models.CatalogItem)
    if type:
        query = query.filter(models.CatalogItem.type == type.strip().upper())
    if q and q.strip():
        query = query.filter(models.CatalogItem.name.ilike(f"%{q.strip()}%"))
    items = query.order_by(models.CatalogItem.id.asc()).all()
    return [_catalog_to_response(item) for item in items]


@app.get("/api/v1/users/me/skills", response_model=list[schemas.UserSkillResponse])
def get_my_skills(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_user_skills_list(db, current_user.id)


@app.put("/api/v1/users/me/skills", response_model=list[schemas.UserSkillResponse])
def update_my_skills(
    data: schemas.UpdateSkillsRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    normalized: dict[int, tuple[int, bool]] = {}
    if data.skills is not None:
        for entry in data.skills:
            normalized[entry.catalog_item_id] = (entry.proficiency_level, entry.is_active)
    elif data.item_ids is not None:
        for item_id in data.item_ids:
            normalized[item_id] = (3, True)

    _validate_catalog_items_dict(db, set(normalized.keys()))

    db.query(models.UserSkill).filter(
        models.UserSkill.user_id == current_user.id
    ).delete()

    for item_id, (level, active) in normalized.items():
        db.add(
            models.UserSkill(
                user_id=current_user.id,
                item_id=item_id,
                proficiency_level=level,
                is_active=active,
            )
        )

    db.commit()
    return _get_user_skills_list(db, current_user.id)


# --- 3. LISTINGS ---
@app.get("/api/v1/listings/feed", response_model=list[schemas.ListingFeedResponse])
def get_listings_feed(
    viewer: models.User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    viewer_skills = _get_user_skills_list(db, viewer.id) if viewer else []
    active_boosts = _get_active_boosts_map(db)

    rows = (
        db.query(models.Listing, models.User)
        .join(models.User, models.Listing.user_id == models.User.id)
        .filter(
            models.Listing.active.is_(True),
            models.Listing.status == "ACTIVE",
            _not_expired(),
        )
        .order_by(models.Listing.created_at.desc())
        .all()
    )

    feed = [
        _compute_listing_data(
            db=db,
            listing=listing,
            author=author,
            viewer=viewer,
            viewer_skills=viewer_skills,
            active_boosts_by_item=active_boosts,
        )[0]
        for listing, author in rows
    ]
    feed.sort(key=lambda item: item.match_score, reverse=True)
    return feed


@app.get("/api/v1/listings/mine", response_model=list[schemas.ListingFeedResponse])
def get_my_listings(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    viewer_skills = _get_user_skills_list(db, current_user.id)
    active_boosts = _get_active_boosts_map(db)

    listings = (
        db.query(models.Listing)
        .filter(models.Listing.user_id == current_user.id)
        .order_by(models.Listing.created_at.desc())
        .all()
    )

    return [
        _compute_listing_data(
            db=db,
            listing=listing,
            author=current_user,
            viewer=current_user,
            viewer_skills=viewer_skills,
            active_boosts_by_item=active_boosts,
        )[0]
        for listing in listings
    ]


@app.post(
    "/api/v1/listings",
    response_model=schemas.ListingFeedResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_listing(
    data: schemas.ListingCreateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item_ids = {item.item_id for item in data.items if item.item_id is not None}
    catalog_by_id = _validate_catalog_items_dict(db, item_ids)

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

    for item in data.items:
        cat = catalog_by_id[item.item_id]
        db.add(
            models.ListingItem(
                listing_id=listing.id,
                item_id=cat.id,
                side=item.side,
                quantity=item.quantity,
                unit=item.unit or cat.default_unit,
                weight=item.weight,
            )
        )

    try:
        current_user.xp = (current_user.xp or 0) + XP_REWARD_CREATE_LISTING
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplikat pozycji (listing_id, item_id, side).",
        )

    db.refresh(listing)
    db.refresh(current_user)
    viewer_skills = _get_user_skills_list(db, current_user.id)
    active_boosts = _get_active_boosts_map(db)
    listing_out, _ = _compute_listing_data(
        db=db,
        listing=listing,
        author=current_user,
        viewer=current_user,
        viewer_skills=viewer_skills,
        active_boosts_by_item=active_boosts,
        xp_awarded=XP_REWARD_CREATE_LISTING,
    )
    return listing_out


@app.put("/api/v1/listings/{listing_id}", response_model=schemas.ListingFeedResponse)
def update_listing(
    listing_id: int,
    data: schemas.ListingUpdateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    listing = db.query(models.Listing).filter(models.Listing.id == listing_id).first()
    if not listing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nie znaleziono ogłoszenia.",
        )
    if listing.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Możesz edytować tylko własne ogłoszenia.",
        )

    if data.title is not None:
        clean_title = data.title.strip()
        if not clean_title:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Tytuł ogłoszenia nie może być pusty.",
            )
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
    if listing.time_mode == "STRICT" and (next_start is not None or next_end is not None):
        start_val = next_start or listing.starts_at
        end_val = next_end or listing.ends_at
        if start_val is None or end_val is None or end_val <= start_val:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Dla trybu STRICT podaj poprawne daty początku i końca okna.",
            )
        listing.starts_at = start_val
        listing.ends_at = end_val

    if data.items is not None:
        offering = [i for i in data.items if i.side == "OFFER"]
        wanting = [i for i in data.items if i.side == "WANT"]
        if not offering or not wanting:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Dodaj co najmniej jedną pozycję w sekcji „Co oferujesz” oraz „Czego oczekujesz”.",
            )
        item_ids = {item.item_id for item in data.items if item.item_id is not None}
        catalog_by_id = _validate_catalog_items_dict(db, item_ids)

        db.query(models.ListingItem).filter(
            models.ListingItem.listing_id == listing.id
        ).delete()
        for item in data.items:
            cat = catalog_by_id[item.item_id]
            db.add(
                models.ListingItem(
                    listing_id=listing.id,
                    item_id=cat.id,
                    side=item.side,
                    quantity=item.quantity,
                    unit=item.unit or cat.default_unit,
                    weight=item.weight,
                )
            )

    xp_awarded = 0
    if listing.status == "CLOSED" and not listing.completion_xp_awarded:
        listing.completion_xp_awarded = True
        current_user.xp = (current_user.xp or 0) + XP_REWARD_COMPLETE_LISTING
        xp_awarded = XP_REWARD_COMPLETE_LISTING

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplikat pozycji (listing_id, item_id, side).",
        )

    db.refresh(listing)
    db.refresh(current_user)
    viewer_skills = _get_user_skills_list(db, current_user.id)
    active_boosts = _get_active_boosts_map(db)
    return _compute_listing_data(
        db=db,
        listing=listing,
        author=current_user,
        viewer=current_user,
        viewer_skills=viewer_skills,
        active_boosts_by_item=active_boosts,
        xp_awarded=xp_awarded,
    )[0]


@app.delete("/api/v1/listings/{listing_id}")
def delete_listing(
    listing_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    listing = db.query(models.Listing).filter(models.Listing.id == listing_id).first()
    if not listing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nie znaleziono ogłoszenia.",
        )
    if listing.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Możesz usunąć tylko własne ogłoszenia.",
        )

    match_ids = [
        row.id
        for row in db.query(models.Match.id)
        .filter(models.Match.listing_id == listing.id)
        .all()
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


# --- 4. MATCHES ---
def _build_match_response(
    db: Session,
    match: models.Match,
    listing: models.Listing,
    author: models.User,
    candidate: models.User,
    candidate_skills: list[schemas.UserSkillResponse],
    active_boosts: dict[int, models.SponsoredBoost],
    xp_awarded: int = 0,
) -> schemas.MatchResponse:
    offered_rows = (
        db.query(models.MatchOfferedItem, models.CatalogItem)
        .join(models.CatalogItem, models.MatchOfferedItem.item_id == models.CatalogItem.id)
        .filter(models.MatchOfferedItem.match_id == match.id)
        .all()
    )
    offered_override = [(cat, moi.quantity) for moi, cat in offered_rows]
    listing_out, auto_skills = _compute_listing_data(
        db=db,
        listing=listing,
        author=author,
        viewer=candidate,
        viewer_skills=candidate_skills,
        active_boosts_by_item=active_boosts,
        offered_items_override=offered_override,
    )
    offered_out = [
        schemas.MatchOfferedItemOutput(
            catalog_item_id=cat.id,
            name=cat.name,
            quantity=moi.quantity,
            unit=cat.default_unit,
        )
        for moi, cat in offered_rows
    ]
    msg_rows = (
        db.query(models.MatchMessage)
        .filter(models.MatchMessage.match_id == match.id)
        .order_by(models.MatchMessage.created_at.asc(), models.MatchMessage.id.asc())
        .all()
    )
    messages_out = [
        schemas.MatchMessageOutput(
            id=msg.id,
            sender=msg.sender_role,
            sender_name=msg.sender_name,
            text=msg.text,
            created_at=msg.created_at,
        )
        for msg in msg_rows
    ]

    return schemas.MatchResponse(
        id=match.id,
        listing_id=listing.id,
        listing_title=listing.title,
        author_name=author.name or author.email,
        candidate_user_id=candidate.id,
        candidate_name=candidate.name or candidate.email,
        candidate_reputation=candidate.reputation_score,
        candidate_distance_km=listing_out.author.distance_km,
        candidate_level=candidate.level,
        offered_items=offered_out,
        auto_included_skills=auto_skills,
        note=match.note or "",
        messages=messages_out,
        match_score=listing_out.match_score,
        score_breakdown=listing_out.score_breakdown,
        status=match.status,
        created_at=match.created_at,
        updated_at=match.updated_at,
        xp_awarded=xp_awarded,
    )


def _get_match_bundle(
    db: Session, match_id: int
) -> tuple[models.Match, models.Listing, models.User, models.User]:
    row = (
        db.query(models.Match, models.Listing, models.User)
        .join(models.Listing, models.Match.listing_id == models.Listing.id)
        .join(models.User, models.Listing.user_id == models.User.id)
        .filter(models.Match.id == match_id)
        .first()
    )
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nie znaleziono propozycji wymiany.",
        )
    match, listing, author = row
    candidate = (
        db.query(models.User).filter(models.User.id == match.candidate_user_id).first()
    )
    if not candidate:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nie znaleziono kandydata dla tej propozycji.",
        )
    return match, listing, author, candidate


@app.get("/api/v1/matches", response_model=list[schemas.MatchResponse])
def list_my_matches(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(models.Match, models.Listing, models.User)
        .join(models.Listing, models.Match.listing_id == models.Listing.id)
        .join(models.User, models.Listing.user_id == models.User.id)
        .filter(models.Match.candidate_user_id == current_user.id)
        .order_by(models.Match.created_at.desc())
        .all()
    )
    candidate_skills = _get_user_skills_list(db, current_user.id)
    active_boosts = _get_active_boosts_map(db)

    return [
        _build_match_response(
            db=db,
            match=match,
            listing=listing,
            author=author,
            candidate=current_user,
            candidate_skills=candidate_skills,
            active_boosts=active_boosts,
        )
        for match, listing, author in rows
    ]


@app.get("/api/v1/matches/incoming", response_model=list[schemas.MatchResponse])
def list_incoming_matches(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(models.Match, models.Listing, models.User)
        .join(models.Listing, models.Match.listing_id == models.Listing.id)
        .join(models.User, models.Match.candidate_user_id == models.User.id)
        .filter(
            models.Listing.user_id == current_user.id,
            models.Match.status != "WITHDRAWN",
        )
        .order_by(models.Match.created_at.desc())
        .all()
    )
    active_boosts = _get_active_boosts_map(db)
    skills_cache: dict[int, list[schemas.UserSkillResponse]] = {}

    results: list[schemas.MatchResponse] = []
    for match, listing, candidate in rows:
        if candidate.id not in skills_cache:
            skills_cache[candidate.id] = _get_user_skills_list(db, candidate.id)
        results.append(
            _build_match_response(
                db=db,
                match=match,
                listing=listing,
                author=current_user,
                candidate=candidate,
                candidate_skills=skills_cache[candidate.id],
                active_boosts=active_boosts,
            )
        )
    return results


@app.post(
    "/api/v1/matches/{listing_id}/propose",
    response_model=schemas.MatchResponse,
    status_code=status.HTTP_201_CREATED,
)
def propose_match(
    listing_id: int,
    data: schemas.MatchProposeRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    listing_row = (
        db.query(models.Listing, models.User)
        .join(models.User, models.Listing.user_id == models.User.id)
        .filter(
            models.Listing.id == listing_id,
            models.Listing.active.is_(True),
            _not_expired(),
        )
        .first()
    )
    if not listing_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nie znaleziono aktywnego ogłoszenia.",
        )
    listing, author = listing_row

    if listing.user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Nie możesz wysłać propozycji wymiany do własnego ogłoszenia.",
        )

    existing = (
        db.query(models.Match)
        .filter(
            models.Match.listing_id == listing_id,
            models.Match.candidate_user_id == current_user.id,
            models.Match.status.in_(["PENDING", "ACCEPTED"]),
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Wysłałeś już aktywną propozycję wymiany dla tego ogłoszenia.",
        )

    offered_ids = {item.catalog_item_id for item in data.offered_items}
    cats = _validate_catalog_items_dict(db, offered_ids)
    offered_override = [(cats[item.catalog_item_id], item.quantity) for item in data.offered_items]

    candidate_skills = _get_user_skills_list(db, current_user.id)
    active_boosts = _get_active_boosts_map(db)
    listing_out, auto_skills = _compute_listing_data(
        db=db,
        listing=listing,
        author=author,
        viewer=current_user,
        viewer_skills=candidate_skills,
        active_boosts_by_item=active_boosts,
        offered_items_override=offered_override,
    )

    if len(offered_override) == 0 and len(auto_skills) == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Wybierz co najmniej jeden zasób do wymiany lub aktywuj pasującą umiejętność w profilu.",
        )

    match = models.Match(
        listing_id=listing.id,
        candidate_user_id=current_user.id,
        note=data.note.strip(),
        match_score=listing_out.match_score,
        status="PENDING",
    )
    db.add(match)
    db.flush()

    db.add(models.MatchMember(match_id=match.id, listing_id=listing.id, accepted=False))
    for cat, qty in offered_override:
        db.add(models.MatchOfferedItem(match_id=match.id, item_id=cat.id, quantity=qty))

    db.commit()
    db.refresh(match)
    return _build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=current_user,
        candidate_skills=candidate_skills,
        active_boosts=active_boosts,
    )


@app.put("/api/v1/matches/{match_id}", response_model=schemas.MatchResponse)
def update_match(
    match_id: int,
    data: schemas.MatchUpdateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match, listing, author, candidate = _get_match_bundle(db, match_id)
    if candidate.id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Możesz edytować tylko własną propozycję.",
        )
    if match.status != "PENDING":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Można edytować tylko propozycję oczekującą na decyzję.",
        )

    if data.offered_items is not None:
        offered_ids = {item.catalog_item_id for item in data.offered_items}
        cats = _validate_catalog_items_dict(db, offered_ids)
        offered_override = [(cats[item.catalog_item_id], item.quantity) for item in data.offered_items]
    else:
        offered_rows = (
            db.query(models.MatchOfferedItem, models.CatalogItem)
            .join(models.CatalogItem, models.MatchOfferedItem.item_id == models.CatalogItem.id)
            .filter(models.MatchOfferedItem.match_id == match.id)
            .all()
        )
        offered_override = [(cat, moi.quantity) for moi, cat in offered_rows]

    candidate_skills = _get_user_skills_list(db, current_user.id)
    active_boosts = _get_active_boosts_map(db)
    listing_out, auto_skills = _compute_listing_data(
        db=db,
        listing=listing,
        author=author,
        viewer=current_user,
        viewer_skills=candidate_skills,
        active_boosts_by_item=active_boosts,
        offered_items_override=offered_override,
    )

    if len(offered_override) == 0 and len(auto_skills) == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Wybierz co najmniej jeden zasób do wymiany lub aktywuj pasującą umiejętność w profilu.",
        )

    if data.offered_items is not None:
        db.query(models.MatchOfferedItem).filter(
            models.MatchOfferedItem.match_id == match.id
        ).delete()
        for cat, qty in offered_override:
            db.add(models.MatchOfferedItem(match_id=match.id, item_id=cat.id, quantity=qty))

    if data.note is not None:
        match.note = data.note.strip()[:300]
    match.match_score = listing_out.match_score
    match.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(match)
    return _build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
        candidate_skills=candidate_skills,
        active_boosts=active_boosts,
    )


@app.delete("/api/v1/matches/{match_id}")
def delete_match(
    match_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match, _, _, candidate = _get_match_bundle(db, match_id)
    if candidate.id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Możesz usunąć tylko własną propozycję.",
        )
    if match.status in ("PENDING", "ACCEPTED"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Najpierw wycofaj aktywną propozycję, zanim usuniesz ją z listy.",
        )

    db.query(models.MatchMessage).filter(models.MatchMessage.match_id == match.id).delete()
    db.query(models.MatchOfferedItem).filter(models.MatchOfferedItem.match_id == match.id).delete()
    db.query(models.MatchMember).filter(models.MatchMember.match_id == match.id).delete()
    db.delete(match)
    db.commit()
    return {"status": "deleted", "id": match_id}


@app.post("/api/v1/matches/{match_id}/message", response_model=schemas.MatchResponse)
def send_candidate_message(
    match_id: int,
    data: schemas.MatchMessageRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match, listing, author, candidate = _get_match_bundle(db, match_id)
    if candidate.id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Brak uprawnień do wysłania wiadomości w tej propozycji.",
        )
    if match.status not in ("PENDING", "ACCEPTED"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Wątek wiadomości jest zamknięty dla tego statusu propozycji.",
        )

    text_msg = data.message.strip()
    if not text_msg:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Wpisz treść wiadomości przed wysłaniem.",
        )

    db.add(
        models.MatchMessage(
            match_id=match.id,
            sender_user_id=current_user.id,
            sender_role="candidate",
            sender_name=current_user.name or current_user.email,
            text=text_msg,
        )
    )
    db.commit()
    return _build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
        candidate_skills=_get_user_skills_list(db, candidate.id),
        active_boosts=_get_active_boosts_map(db),
    )


@app.post("/api/v1/matches/{match_id}/withdraw", response_model=schemas.MatchResponse)
def withdraw_match(
    match_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match, listing, author, candidate = _get_match_bundle(db, match_id)
    if candidate.id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Możesz wycofać tylko własną propozycję.",
        )
    if match.status not in ("PENDING", "ACCEPTED"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Nie można wycofać propozycji w bieżącym statusie.",
        )

    match.status = "WITHDRAWN"
    match.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
        candidate_skills=_get_user_skills_list(db, candidate.id),
        active_boosts=_get_active_boosts_map(db),
    )


@app.post("/api/v1/matches/{match_id}/complete", response_model=schemas.MatchResponse)
def complete_match(
    match_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match, listing, author, candidate = _get_match_bundle(db, match_id)
    if candidate.id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Brak uprawnień do aktualizacji tej propozycji.",
        )
    if match.status != "ACCEPTED":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Można zakończyć tylko zaakceptowaną wymianę.",
        )

    match.status = "COMPLETED"
    match.updated_at = datetime.now(timezone.utc)
    author.xp = (author.xp or 0) + XP_REWARD_COMPLETE_MATCH
    candidate.xp = (candidate.xp or 0) + XP_REWARD_COMPLETE_MATCH
    db.commit()
    db.refresh(candidate)
    return _build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
        candidate_skills=_get_user_skills_list(db, candidate.id),
        active_boosts=_get_active_boosts_map(db),
        xp_awarded=XP_REWARD_COMPLETE_MATCH,
    )


@app.post("/api/v1/matches/{match_id}/respond", response_model=schemas.MatchResponse)
def respond_to_match(
    match_id: int,
    data: schemas.MatchRespondRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match, listing, author, candidate = _get_match_bundle(db, match_id)
    if author.id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tylko autor ogłoszenia może odpowiadać na otrzymane propozycje.",
        )

    clean_msg = data.message.strip()
    xp_awarded = 0
    if data.action == "REPLY":
        if not clean_msg:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Wpisz odpowiedź przed wysłaniem.",
            )
    elif data.action == "ACCEPT":
        if match.status != "PENDING":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Można zaakceptować tylko oczekującą propozycję.",
            )
        match.status = "ACCEPTED"
        db.query(models.MatchMember).filter(
            models.MatchMember.match_id == match.id
        ).update({"accepted": True})
    elif data.action == "REJECT":
        if match.status not in ("PENDING", "ACCEPTED"):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Nie można odrzucić propozycji w bieżącym statusie.",
            )
        match.status = "REJECTED"
        db.query(models.MatchMember).filter(
            models.MatchMember.match_id == match.id
        ).update({"accepted": False})
    elif data.action == "COMPLETE":
        if match.status != "ACCEPTED":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Można zakończyć tylko zaakceptowaną wymianę.",
            )
        match.status = "COMPLETED"
        author.xp = (author.xp or 0) + XP_REWARD_COMPLETE_MATCH
        candidate.xp = (candidate.xp or 0) + XP_REWARD_COMPLETE_MATCH
        xp_awarded = XP_REWARD_COMPLETE_MATCH

    if clean_msg:
        db.add(
            models.MatchMessage(
                match_id=match.id,
                sender_user_id=current_user.id,
                sender_role="author",
                sender_name=current_user.name or current_user.email,
                text=clean_msg,
            )
        )

    match.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(author)
    return _build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
        candidate_skills=_get_user_skills_list(db, candidate.id),
        active_boosts=_get_active_boosts_map(db),
        xp_awarded=xp_awarded,
    )


# --- 5. ADMIN BOOSTS ---
@app.post(
    "/api/v1/admin/boosts",
    response_model=schemas.BoostResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_boost(data: schemas.BoostCreateRequest, db: Session = Depends(get_db)):
    item = (
        db.query(models.CatalogItem)
        .filter(models.CatalogItem.id == data.item_id)
        .first()
    )
    if not item:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Podany item_id nie istnieje w catalog_items.",
        )

    boost = models.SponsoredBoost(
        item_id=data.item_id,
        sponsor_name=data.sponsor_name.strip(),
        multiplier=data.multiplier,
        starts_at=data.starts_at,
        ends_at=data.ends_at,
    )
    db.add(boost)
    db.commit()
    db.refresh(boost)
    return boost
