from fastapi import Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

from core.config import settings
from core.exceptions import conflict, unauthorized
from core.security import (
    create_access_token,
    hash_password,
    set_auth_cookie,
    verify_password,
)
from db import models
from levels import compute_level_info
from schemas.auth import (
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    UserResponse,
    UserUpdateRequest,
)
from schemas.common import LocationPayload
from services.catalog_service import validate_catalog_items_map


def user_to_response(user: models.User) -> UserResponse:
    return UserResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        username=user.username,
        bio=user.bio or "",
        avatar_url=user.avatar_url or "",
        community=user.community,
        is_producer=user.is_producer,
        location=LocationPayload(
            label=user.community,
            lat=user.location_lat,
            lng=user.location_lng,
        ),
        reputation_score=user.reputation_score,
        **compute_level_info(user.xp),
    )


def build_auth_response(user: models.User, response: Response) -> AuthResponse:
    token = create_access_token(user.id)
    set_auth_cookie(response, token)
    base = user_to_response(user)
    return AuthResponse(
        **base.model_dump(),
        access_token=token,
        token_type="bearer",
        user_id=user.id,
    )


def register_user(
    db: Session,
    data: RegisterRequest,
    response: Response,
) -> AuthResponse:
    normalized_email = data.email.strip().lower()
    if db.query(models.User).filter(models.User.email == normalized_email).first():
        raise conflict("Użytkownik z takim e-mailem już istnieje.")

    clean_username = data.username.strip() if data.username and data.username.strip() else None
    if clean_username and (
        db.query(models.User).filter(models.User.username == clean_username).first()
    ):
        raise conflict("Taka nazwa użytkownika jest już zajęta.")

    validate_catalog_items_map(db, set(data.skill_ids))

    community = (
        (data.location.label.strip() if data.location and data.location.label else None)
        or (data.community.strip() if data.community and data.community.strip() else None)
        or settings.default_location_label
    )
    lat = data.location.lat if data.location else settings.default_location_lat
    lng = data.location.lng if data.location else settings.default_location_lng
    display_name = (
        (data.full_name.strip() if data.full_name and data.full_name.strip() else None)
        or (data.name.strip() if data.name and data.name.strip() else None)
        or clean_username
        or normalized_email.split("@")[0]
    )

    user = models.User(
        email=normalized_email,
        password_hash=hash_password(data.password),
        name=display_name,
        username=clean_username,
        community=community,
        location_lat=lat,
        location_lng=lng,
        is_producer=data.is_producer,
        reputation_score=settings.default_reputation,
    )
    db.add(user)
    db.flush()

    for item_id in set(data.skill_ids):
        db.add(models.UserSkill(user_id=user.id, item_id=item_id))

    db.commit()
    db.refresh(user)
    return build_auth_response(user, response)


def login_user(
    db: Session,
    data: LoginRequest,
    response: Response,
) -> AuthResponse:
    identifier = (data.email or data.username or "").strip()
    normalized = identifier.lower()

    user = (
        db.query(models.User)
        .filter(
            or_(
                models.User.email == normalized,
                models.User.username == identifier,
            )
        )
        .first()
    )
    if not user or not verify_password(data.password, user.password_hash):
        raise unauthorized("Niepoprawny e-mail, nazwa użytkownika lub hasło.")

    return build_auth_response(user, response)


def update_profile(
    db: Session,
    current_user: models.User,
    data: UserUpdateRequest,
) -> UserResponse:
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
            raise conflict("Taka nazwa użytkownika jest już zajęta.")
        current_user.username = clean_un
    if data.bio is not None:
        current_user.bio = data.bio.strip()[: settings.max_bio_length]
    if data.avatar_url is not None:
        current_user.avatar_url = data.avatar_url
    if data.location is not None and data.location.label.strip():
        current_user.community = data.location.label.strip()
        current_user.location_lat = data.location.lat
        current_user.location_lng = data.location.lng

    db.commit()
    db.refresh(current_user)
    return user_to_response(current_user)
