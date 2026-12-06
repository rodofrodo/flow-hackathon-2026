import uuid
from datetime import timedelta

from fastapi import Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import (
    INITIAL_TRUST_SCORE,
    TrustTier,
    UserRole,
    VerificationStatus,
)
from app.core.errors import (
    ERR_EMAIL_ALREADY_EXISTS,
    ERR_INVALID_CREDENTIALS,
    ERR_NIP_ALREADY_EXISTS,
    ERR_REFRESH_EXPIRED,
    ERR_REFRESH_INVALID,
    ERR_REFRESH_MISSING,
    ERR_REFRESH_REUSE_DETECTED,
    ERR_USER_INACTIVE,
    conflict,
    unauthorized,
)
from app.core.geo import require_polish_city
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
from app.core.time import utcnow
from app.modules.identity.models import RefreshToken, User
from app.modules.identity.profile_service import user_to_response
from app.modules.identity.schemas import AuthTokenResponse, LoginRequest, RegisterRequest


def _issue_session_tokens(
    db: Session,
    user: User,
    response: Response,
    cfg: Settings,
    user_agent: str | None = None,
    family_id: str | None = None,
) -> str:
    now = utcnow()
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

    resolved_city, city_lat, city_lng = require_polish_city(
        data.city, postal_code=data.postal_code
    )
    resolved_lat = data.location_lat if data.location_lat is not None else city_lat
    resolved_lng = data.location_lng if data.location_lng is not None else city_lng

    now = utcnow()
    user = User(
        email=normalized_email,
        password_hash=hash_password(data.password),
        role=UserRole.USER.value,
        account_type=data.account_type.value,
        display_name=data.display_name,
        company_name=data.company_name,
        nip=normalized_nip,
        phone=data.phone.strip() if data.phone else None,
        city=resolved_city,
        postal_code=data.postal_code.strip() if data.postal_code else None,
        location_lat=resolved_lat,
        location_lng=resolved_lng,
        service_radius_km=data.service_radius_km,
        supports_shipping=data.supports_shipping,
        verification_status=VerificationStatus.UNVERIFIED.value,
        trust_score=INITIAL_TRUST_SCORE,
        trust_tier=TrustTier.NEW.value,
        is_active=True,
        created_at=now,
        updated_at=now,
        last_active_at=now,
    )
    try:
        db.add(user)
        db.flush()
        access_token = _issue_session_tokens(db, user, response, cfg, user_agent=user_agent)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        clear_refresh_cookie(response, cfg)
        err_text = str(exc.orig).lower() if exc.orig else str(exc).lower()
        if "nip" in err_text:
            raise conflict(
                ERR_NIP_ALREADY_EXISTS,
                "Konto z takim numerem NIP już istnieje.",
                {"nip": "Numer NIP jest już zarejestrowany."},
            ) from exc
        raise conflict(
            ERR_EMAIL_ALREADY_EXISTS,
            "Konto z takim adresem e-mail już istnieje.",
            {"email": "Adres e-mail jest już zajęty."},
        ) from exc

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

    user.last_active_at = utcnow()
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
    query = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash)
    if db.get_bind() is not None and db.get_bind().dialect.name == "postgresql":
        query = query.with_for_update()
    token_row = query.first()
    if token_row is None:
        clear_refresh_cookie(response, cfg)
        raise unauthorized(ERR_REFRESH_INVALID, "Nieprawidłowy token odświeżania sesji.")

    now = utcnow()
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
            token_row.revoked_at = utcnow()
            db.commit()
    clear_refresh_cookie(response, cfg)
    return {"status": "ok"}
