import uuid
from datetime import UTC, datetime, timedelta

from fastapi import Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import (
    AccountType,
    CapabilityCategory,
    ListingStatus,
    ProposalStatus,
    TrustEventType,
    TrustTier,
    UserRole,
    VerificationStatus,
)
from app.core.errors import (
    ERR_CAPABILITY_NOT_FOUND,
    ERR_EMAIL_ALREADY_EXISTS,
    ERR_INVALID_CREDENTIALS,
    ERR_NIP_ALREADY_EXISTS,
    ERR_NOT_FOUND,
    ERR_REFRESH_EXPIRED,
    ERR_REFRESH_INVALID,
    ERR_REFRESH_MISSING,
    ERR_REFRESH_REUSE_DETECTED,
    ERR_USER_INACTIVE,
    ERR_VALIDATION_FAILED,
    ERR_VEHICLE_MAKE_NOT_FOUND,
    conflict,
    not_found,
    unauthorized,
    unprocessable,
)
from app.core.security import (
    clear_refresh_cookie,
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    normalize_and_validate_nip,
    set_refresh_cookie,
    verify_password,
)
from app.modules.identity.models import (
    Capability,
    RefreshToken,
    User,
    UserBrandSpecialization,
    UserCapability,
)
from app.modules.identity.schemas import (
    AdminVerificationUpdateRequest,
    AuthTokenResponse,
    BrandSpecializationResponse,
    CapabilityResponse,
    LoginRequest,
    PublicUserProfileResponse,
    RegisterRequest,
    UserCapabilitiesResponse,
    UserCapabilitiesUpdateRequest,
    UserCapabilityItemResponse,
    UserResponse,
    UserUpdateRequest,
)


def user_to_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        email=user.email,
        role=UserRole(user.role),
        account_type=AccountType(user.account_type),
        display_name=user.display_name,
        company_name=user.company_name,
        nip=user.nip,
        phone=user.phone,
        bio=user.bio or "",
        avatar_media_id=str(user.avatar_media_id) if user.avatar_media_id else None,
        city=user.city or "",
        postal_code=user.postal_code,
        location_lat=user.location_lat,
        location_lng=user.location_lng,
        service_radius_km=user.service_radius_km,
        supports_shipping=user.supports_shipping,
        verification_status=VerificationStatus(user.verification_status),
        verified_at=user.verified_at,
        trust_score=user.trust_score,
        trust_tier=TrustTier(user.trust_tier),
        is_active=user.is_active,
        created_at=user.created_at,
    )


def _issue_session_tokens(
    db: Session,
    user: User,
    response: Response,
    cfg: Settings,
    user_agent: str | None = None,
    family_id: str | None = None,
) -> str:
    now = datetime.now(UTC)
    access_token = create_access_token(
        user_id=user.id,
        role=user.role,
        secret_key=cfg.jwt_secret_key,
        ttl_min=cfg.jwt_access_ttl_min,
        algorithm=cfg.jwt_algorithm,
    )
    raw_refresh = generate_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_refresh_token(raw_refresh),
            family_id=family_id or str(uuid.uuid4()),
            expires_at=now + timedelta(days=cfg.jwt_refresh_ttl_days),
            user_agent=(user_agent or "")[:255] or None,
        )
    )
    set_refresh_cookie(response, raw_refresh, cfg)
    return access_token


def register_user(
    db: Session,
    data: RegisterRequest,
    response: Response,
    cfg: Settings,
    user_agent: str | None = None,
) -> AuthTokenResponse:
    normalized_email = data.email.strip().lower()
    if db.query(User).filter(User.email == normalized_email).first():
        raise conflict(
            ERR_EMAIL_ALREADY_EXISTS,
            "Konto z takim adresem e-mail już istnieje.",
            {"email": "Adres e-mail jest już zajęty."},
        )

    normalized_nip: str | None = None
    if data.nip:
        normalized_nip = normalize_and_validate_nip(data.nip)
        if db.query(User).filter(User.nip == normalized_nip).first():
            raise conflict(
                ERR_NIP_ALREADY_EXISTS,
                "Konto z takim numerem NIP już istnieje.",
                {"nip": "Numer NIP jest już zarejestrowany."},
            )

    now = datetime.now(UTC)
    user = User(
        email=normalized_email,
        password_hash=hash_password(data.password),
        role=UserRole.USER.value,
        account_type=data.account_type.value,
        display_name=data.display_name,
        company_name=data.company_name,
        nip=normalized_nip,
        phone=data.phone.strip() if data.phone else None,
        city=data.city.strip() or cfg.default_city,
        postal_code=data.postal_code.strip() if data.postal_code else None,
        location_lat=data.location_lat if data.location_lat is not None else cfg.default_lat,
        location_lng=data.location_lng if data.location_lng is not None else cfg.default_lng,
        service_radius_km=data.service_radius_km,
        supports_shipping=data.supports_shipping,
        verification_status=VerificationStatus.UNVERIFIED.value,
        trust_score=36,
        trust_tier=TrustTier.NEW.value,
        is_active=True,
        created_at=now,
        updated_at=now,
        last_active_at=now,
    )
    db.add(user)
    db.flush()

    access_token = _issue_session_tokens(db, user, response, cfg, user_agent=user_agent)
    db.commit()
    db.refresh(user)
    return AuthTokenResponse(access_token=access_token, user=user_to_response(user))


def login_user(
    db: Session,
    data: LoginRequest,
    response: Response,
    cfg: Settings,
    user_agent: str | None = None,
) -> AuthTokenResponse:
    normalized_email = data.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(data.password, user.password_hash):
        raise unauthorized(ERR_INVALID_CREDENTIALS, "Nieprawidłowy adres e-mail lub hasło.")
    if not user.is_active:
        raise unauthorized(ERR_USER_INACTIVE, "Konto użytkownika jest nieaktywne.")

    user.last_active_at = datetime.now(UTC)
    access_token = _issue_session_tokens(db, user, response, cfg, user_agent=user_agent)
    db.commit()
    db.refresh(user)
    return AuthTokenResponse(access_token=access_token, user=user_to_response(user))


def refresh_session(
    db: Session,
    raw_refresh_token: str | None,
    response: Response,
    cfg: Settings,
    user_agent: str | None = None,
) -> AuthTokenResponse:
    if not raw_refresh_token:
        raise unauthorized(ERR_REFRESH_MISSING, "Brak tokena odświeżania sesji.")

    token_hash = hash_refresh_token(raw_refresh_token)
    token_row = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()
    if token_row is None:
        clear_refresh_cookie(response, cfg)
        raise unauthorized(ERR_REFRESH_INVALID, "Nieprawidłowy token odświeżania sesji.")

    now = datetime.now(UTC)
    if token_row.revoked_at is not None:
        db.query(RefreshToken).filter(
            RefreshToken.family_id == token_row.family_id,
            RefreshToken.revoked_at.is_(None),
        ).update({"revoked_at": now}, synchronize_session=False)
        db.commit()
        clear_refresh_cookie(response, cfg)
        raise unauthorized(
            ERR_REFRESH_REUSE_DETECTED,
            "Wykryto ponowne użycie tokena odświeżania. Sesja została unieważniona.",
        )

    if token_row.expires_at <= now:
        token_row.revoked_at = now
        db.commit()
        clear_refresh_cookie(response, cfg)
        raise unauthorized(ERR_REFRESH_EXPIRED, "Token odświeżania sesji wygasł.")

    user = db.query(User).filter(User.id == token_row.user_id).first()
    if user is None or not user.is_active:
        clear_refresh_cookie(response, cfg)
        raise unauthorized(ERR_USER_INACTIVE, "Konto użytkownika jest nieaktywne lub nie istnieje.")

    token_row.revoked_at = now
    user.last_active_at = now
    access_token = _issue_session_tokens(
        db,
        user,
        response,
        cfg,
        user_agent=user_agent,
        family_id=token_row.family_id,
    )
    db.commit()
    db.refresh(user)
    return AuthTokenResponse(access_token=access_token, user=user_to_response(user))


def logout_session(
    db: Session,
    raw_refresh_token: str | None,
    response: Response,
    cfg: Settings,
) -> dict[str, str]:
    if raw_refresh_token:
        token_hash = hash_refresh_token(raw_refresh_token)
        token_row = (
            db.query(RefreshToken)
            .filter(RefreshToken.token_hash == token_hash, RefreshToken.revoked_at.is_(None))
            .first()
        )
        if token_row is not None:
            token_row.revoked_at = datetime.now(UTC)
            db.commit()
    clear_refresh_cookie(response, cfg)
    return {"status": "ok"}


def update_profile(db: Session, current_user: User, data: UserUpdateRequest) -> UserResponse:
    business_identity_changed = False
    verification_reset = False
    if data.display_name is not None:
        current_user.display_name = data.display_name.strip()
    if data.company_name is not None:
        clean_company = data.company_name.strip() or None
        if current_user.account_type == AccountType.BUSINESS.value and not clean_company:
            raise unprocessable(
                ERR_VALIDATION_FAILED,
                "Dla konta firmowego (BUSINESS) wymagana jest nazwa firmy lub warsztatu.",
                {"company_name": "Nazwa firmy nie może być pusta."},
            )
        if clean_company != current_user.company_name:
            business_identity_changed = True
        current_user.company_name = clean_company
    if data.nip is not None:
        cleaned = data.nip.strip()
        if cleaned:
            normalized_nip = normalize_and_validate_nip(cleaned)
            duplicate = (
                db.query(User)
                .filter(User.nip == normalized_nip, User.id != current_user.id)
                .first()
            )
            if duplicate:
                raise conflict(
                    ERR_NIP_ALREADY_EXISTS,
                    "Konto z takim numerem NIP już istnieje.",
                    {"nip": "Numer NIP jest już zarejestrowany."},
                )
            if normalized_nip != current_user.nip:
                business_identity_changed = True
            current_user.nip = normalized_nip
        else:
            if current_user.nip is not None:
                business_identity_changed = True
            current_user.nip = None

    if (
        business_identity_changed
        and current_user.verification_status == VerificationStatus.BUSINESS_VERIFIED.value
    ):
        current_user.verification_status = VerificationStatus.UNVERIFIED.value
        current_user.verified_at = None
        verification_reset = True

    if data.avatar_media_id is not None:
        clean_media_id = data.avatar_media_id.strip()
        if clean_media_id:
            from app.modules.media.service import verify_owned_media

            verify_owned_media(db, current_user.id, clean_media_id)
            current_user.avatar_media_id = clean_media_id
        else:
            current_user.avatar_media_id = None
    if data.phone is not None:
        current_user.phone = data.phone.strip() or None
    if data.bio is not None:
        current_user.bio = data.bio.strip()
    if data.city is not None:
        current_user.city = data.city.strip()
    if data.postal_code is not None:
        current_user.postal_code = data.postal_code.strip() or None
    if data.location_lat is not None:
        current_user.location_lat = data.location_lat
    if data.location_lng is not None:
        current_user.location_lng = data.location_lng
    if data.service_radius_km is not None:
        current_user.service_radius_km = data.service_radius_km
    if data.supports_shipping is not None:
        current_user.supports_shipping = data.supports_shipping

    now = datetime.now(UTC)
    current_user.updated_at = now
    current_user.last_active_at = now
    db.flush()

    if verification_reset:
        from app.modules.reputation.service import recompute_user_trust

        recompute_user_trust(
            db,
            current_user.id,
            event_type=TrustEventType.VERIFICATION_CHANGED.value,
            commit=False,
        )

    db.commit()
    db.refresh(current_user)
    return user_to_response(current_user)


def list_capabilities(
    db: Session, category: CapabilityCategory | None = None
) -> list[CapabilityResponse]:
    query = db.query(Capability).filter(Capability.is_active.is_(True))
    if category is not None:
        query = query.filter(Capability.category == category.value)
    rows = query.order_by(Capability.category.asc(), Capability.code.asc()).all()
    return [
        CapabilityResponse(
            id=row.id,
            code=row.code,
            category=CapabilityCategory(row.category),
            is_active=row.is_active,
        )
        for row in rows
    ]


def get_user_capabilities_and_brands(db: Session, user_id: int) -> UserCapabilitiesResponse:
    from app.modules.listings.models import VehicleMake

    cap_rows = (
        db.query(UserCapability, Capability)
        .join(Capability, Capability.id == UserCapability.capability_id)
        .filter(UserCapability.user_id == user_id)
        .order_by(Capability.category.asc(), Capability.code.asc())
        .all()
    )
    capabilities = [
        UserCapabilityItemResponse(
            capability_id=cap.id,
            code=cap.code,
            category=CapabilityCategory(cap.category),
            proficiency_level=uc.proficiency_level,
            is_active=uc.is_active,
        )
        for uc, cap in cap_rows
    ]

    brand_rows = (
        db.query(UserBrandSpecialization, VehicleMake)
        .join(VehicleMake, VehicleMake.id == UserBrandSpecialization.vehicle_make_id)
        .filter(UserBrandSpecialization.user_id == user_id)
        .order_by(VehicleMake.sort_order.asc(), VehicleMake.name.asc())
        .all()
    )
    brands = [
        BrandSpecializationResponse(
            vehicle_make_id=make.id,
            code=make.code,
            name=make.name,
        )
        for _ubs, make in brand_rows
    ]
    return UserCapabilitiesResponse(capabilities=capabilities, brand_specializations=brands)


def replace_user_capabilities_and_brands(
    db: Session,
    current_user: User,
    data: UserCapabilitiesUpdateRequest,
) -> UserCapabilitiesResponse:
    from app.modules.listings.models import VehicleMake

    requested_cap_ids = [item.capability_id for item in data.capabilities]
    if requested_cap_ids:
        existing_caps = {
            c.id: c
            for c in db.query(Capability)
            .filter(Capability.id.in_(requested_cap_ids), Capability.is_active.is_(True))
            .all()
        }
        missing_caps = [cid for cid in requested_cap_ids if cid not in existing_caps]
        if missing_caps:
            raise unprocessable(
                ERR_CAPABILITY_NOT_FOUND,
                f"Nie znaleziono specjalizacji o ID: {missing_caps}.",
                {"capabilities": "Podano nieistniejącą lub nieaktywną specjalizację."},
            )

    unique_make_ids = list(dict.fromkeys(data.vehicle_make_ids))
    if unique_make_ids:
        existing_make_ids = {
            m.id for m in db.query(VehicleMake).filter(VehicleMake.id.in_(unique_make_ids)).all()
        }
        missing_makes = [mid for mid in unique_make_ids if mid not in existing_make_ids]
        if missing_makes:
            raise unprocessable(
                ERR_VEHICLE_MAKE_NOT_FOUND,
                f"Nie znaleziono marek pojazdów o ID: {missing_makes}.",
                {"vehicle_make_ids": "Podano nieistniejącą markę pojazdu."},
            )

    db.query(UserCapability).filter(UserCapability.user_id == current_user.id).delete()
    seen_caps: set[int] = set()
    for item in data.capabilities:
        if item.capability_id in seen_caps:
            continue
        seen_caps.add(item.capability_id)
        db.add(
            UserCapability(
                user_id=current_user.id,
                capability_id=item.capability_id,
                proficiency_level=item.proficiency_level,
                is_active=item.is_active,
            )
        )

    db.query(UserBrandSpecialization).filter(
        UserBrandSpecialization.user_id == current_user.id
    ).delete()
    for make_id in unique_make_ids:
        db.add(
            UserBrandSpecialization(
                user_id=current_user.id,
                vehicle_make_id=make_id,
            )
        )

    now = datetime.now(UTC)
    current_user.updated_at = now
    current_user.last_active_at = now
    db.commit()
    return get_user_capabilities_and_brands(db, current_user.id)


def get_public_user_profile(db: Session, user_id: int) -> PublicUserProfileResponse:
    from app.modules.listings.models import Listing
    from app.modules.reputation.models import Review
    from app.modules.transactions.models import Proposal

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if user is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono użytkownika.")

    caps_and_brands = get_user_capabilities_and_brands(db, user.id)
    active_listings_count = (
        db.query(Listing)
        .filter(Listing.author_id == user.id, Listing.status == ListingStatus.ACTIVE.value)
        .count()
    )
    completed_deals_count = (
        db.query(Proposal)
        .join(Listing, Listing.id == Proposal.listing_id)
        .filter(
            Proposal.status == ProposalStatus.COMPLETED.value,
            (Proposal.proposer_id == user.id) | (Listing.author_id == user.id),
        )
        .count()
    )
    rev_stats = (
        db.query(func.count(Review.id), func.avg(Review.rating))
        .filter(Review.reviewee_id == user.id)
        .first()
    )
    reviews_count = int(rev_stats[0] or 0) if rev_stats else 0
    avg_rating = round(float(rev_stats[1]), 2) if rev_stats and rev_stats[1] is not None else None

    return PublicUserProfileResponse(
        id=user.id,
        account_type=AccountType(user.account_type),
        display_name=user.display_name,
        company_name=user.company_name,
        nip=user.nip if user.account_type == AccountType.BUSINESS.value else None,
        bio=user.bio or "",
        avatar_media_id=str(user.avatar_media_id) if user.avatar_media_id else None,
        city=user.city or "",
        service_radius_km=user.service_radius_km,
        supports_shipping=user.supports_shipping,
        verification_status=VerificationStatus(user.verification_status),
        verified_at=user.verified_at,
        trust_score=user.trust_score,
        trust_tier=TrustTier(user.trust_tier),
        capabilities=caps_and_brands.capabilities,
        brand_specializations=caps_and_brands.brand_specializations,
        active_listings_count=active_listings_count,
        completed_deals_count=completed_deals_count,
        reviews_count=reviews_count,
        average_rating=avg_rating,
        created_at=user.created_at,
    )


def apply_trust_snapshot(db: Session, user_id: int, score: int, tier: TrustTier) -> None:
    """Update a user's denormalized trust score and tier through the identity module."""
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        return
    user.trust_score = score
    user.trust_tier = tier.value
    user.updated_at = datetime.now(UTC)


def get_active_user_or_404(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if user is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono użytkownika.")
    return user


def list_users_admin(db: Session) -> list[UserResponse]:
    users = db.query(User).order_by(User.id.asc()).all()
    return [user_to_response(user) for user in users]


def update_user_verification_admin(
    db: Session,
    user_id: int,
    data: AdminVerificationUpdateRequest,
) -> UserResponse:
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono użytkownika.")

    now = datetime.now(UTC)
    user.verification_status = data.verification_status.value
    user.verified_at = None if data.verification_status == VerificationStatus.UNVERIFIED else now
    user.updated_at = now
    db.flush()

    from app.modules.reputation.service import recompute_user_trust

    recompute_user_trust(
        db,
        user.id,
        event_type=TrustEventType.VERIFICATION_CHANGED.value,
        commit=False,
    )
    db.commit()
    db.refresh(user)
    return user_to_response(user)
