from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.enums import (
    AccountType,
    ListingStatus,
    ProposalStatus,
    TrustEventType,
    TrustTier,
    UserRole,
    VerificationStatus,
)
from app.core.errors import (
    ERR_NIP_ALREADY_EXISTS,
    ERR_NOT_FOUND,
    ERR_VALIDATION_FAILED,
    conflict,
    not_found,
    unprocessable,
)
from app.core.geo import normalize_city_key, require_polish_city
from app.core.security import normalize_and_validate_nip
from app.core.time import utcnow
from app.modules.identity.capabilities_service import get_user_capabilities_and_brands
from app.modules.identity.models import User
from app.modules.identity.schemas import (
    AdminVerificationUpdateRequest,
    PublicUserProfileResponse,
    UserResponse,
    UserUpdateRequest,
)
from app.modules.identity.vehicles_service import list_public_user_vehicles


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


def get_active_user_or_404(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if user is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono użytkownika.")
    return user


def _apply_business_identity_updates(
    db: Session, current_user: User, data: UserUpdateRequest
) -> bool:
    """Update company_name/nip and report whether verified business identity changed."""
    changed = False
    if data.company_name is not None:
        clean_company = data.company_name.strip() or None
        if current_user.account_type == AccountType.BUSINESS.value and not clean_company:
            raise unprocessable(
                ERR_VALIDATION_FAILED,
                "Dla konta firmowego (BUSINESS) wymagana jest nazwa firmy lub warsztatu.",
                {"company_name": "Nazwa firmy nie może być pusta."},
            )
        if clean_company != current_user.company_name:
            changed = True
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
                changed = True
            current_user.nip = normalized_nip
        else:
            if current_user.nip is not None:
                changed = True
            current_user.nip = None

    return changed


def _apply_contact_and_geo_updates(
    db: Session, current_user: User, data: UserUpdateRequest
) -> None:
    if data.display_name is not None:
        current_user.display_name = data.display_name.strip()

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
    effective_postal = (
        data.postal_code.strip() if data.postal_code is not None else current_user.postal_code
    )
    city_changed = False
    city_lat: float | None = None
    city_lng: float | None = None
    if data.city is not None:
        canonical_city, city_lat, city_lng = require_polish_city(
            data.city, postal_code=effective_postal
        )
        city_changed = normalize_city_key(canonical_city) != normalize_city_key(current_user.city)
        current_user.city = canonical_city
    if data.postal_code is not None:
        current_user.postal_code = data.postal_code.strip() or None
    if data.location_lat is not None:
        current_user.location_lat = data.location_lat
    if data.location_lng is not None:
        current_user.location_lng = data.location_lng
    if (
        city_lat is not None
        and city_lng is not None
        and data.location_lat is None
        and data.location_lng is None
        and (city_changed or current_user.location_lat is None or current_user.location_lng is None)
    ):
        current_user.location_lat = city_lat
        current_user.location_lng = city_lng
    if data.service_radius_km is not None:
        current_user.service_radius_km = data.service_radius_km
    if data.supports_shipping is not None:
        current_user.supports_shipping = data.supports_shipping


def update_profile(db: Session, current_user: User, data: UserUpdateRequest) -> UserResponse:
    business_identity_changed = _apply_business_identity_updates(db, current_user, data)
    verification_reset = False
    if (
        business_identity_changed
        and current_user.verification_status == VerificationStatus.BUSINESS_VERIFIED.value
    ):
        current_user.verification_status = VerificationStatus.UNVERIFIED.value
        current_user.verified_at = None
        verification_reset = True

    _apply_contact_and_geo_updates(db, current_user, data)

    now = utcnow()
    current_user.updated_at = now
    current_user.last_active_at = now

    try:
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
    except IntegrityError as exc:
        db.rollback()
        raise conflict(
            ERR_NIP_ALREADY_EXISTS,
            "Konto z takim numerem NIP już istnieje.",
            {"nip": "Numer NIP jest już zarejestrowany."},
        ) from exc

    db.refresh(current_user)
    return user_to_response(current_user)


def get_public_user_profile(db: Session, user_id: int) -> PublicUserProfileResponse:
    from app.modules.listings.models import Listing
    from app.modules.reputation.models import Review
    from app.modules.transactions.models import Proposal

    user = get_active_user_or_404(db, user_id)
    caps_and_brands = get_user_capabilities_and_brands(db, user.id)
    public_vehicles = list_public_user_vehicles(db, user.id)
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
        business_segments=caps_and_brands.business_segments,
        part_specializations=caps_and_brands.part_specializations,
        capabilities=caps_and_brands.capabilities,
        brand_specializations=caps_and_brands.brand_specializations,
        vehicles=public_vehicles,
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
    user.updated_at = utcnow()


def list_users_admin(db: Session) -> list[UserResponse]:
    users = db.query(User).order_by(User.id.asc()).all()
    return [user_to_response(user) for user in users]


def update_user_verification_admin(
    db: Session,
    user_id: int,
    data: AdminVerificationUpdateRequest,
) -> UserResponse:
    from app.modules.reputation.service import recompute_user_trust

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono użytkownika.")

    now = utcnow()
    user.verification_status = data.verification_status.value
    user.verified_at = None if data.verification_status == VerificationStatus.UNVERIFIED else now
    user.updated_at = now
    db.flush()

    recompute_user_trust(
        db,
        user.id,
        event_type=TrustEventType.VERIFICATION_CHANGED.value,
        commit=False,
    )
    db.commit()
    db.refresh(user)
    return user_to_response(user)
