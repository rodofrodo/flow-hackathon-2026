import hashlib
import re
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, VerifyMismatchError
from fastapi import Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.enums import UserRole
from app.core.errors import (
    ERR_AUTH_REQUIRED,
    ERR_FORBIDDEN,
    ERR_NIP_INVALID,
    ERR_TOKEN_EXPIRED,
    ERR_TOKEN_INVALID,
    ERR_USER_INACTIVE,
    forbidden,
    unauthorized,
    unprocessable,
)

_password_hasher = PasswordHasher()
_bearer_scheme = HTTPBearer(auto_error=False)
_NIP_WEIGHTS = (6, 5, 7, 2, 3, 4, 5, 6, 7)


def get_app_settings(request: Request) -> Settings:
    return getattr(request.app.state, "settings", None) or get_settings()


def hash_password(raw_password: str) -> str:
    """Hash password with Argon2id."""
    return _password_hasher.hash(raw_password)


def verify_password(raw_password: str, stored_hash: str) -> bool:
    """Verify plaintext password against Argon2id hash."""
    if not stored_hash:
        return False
    try:
        return _password_hasher.verify(stored_hash, raw_password)
    except (VerifyMismatchError, VerificationError):
        return False


def create_access_token(
    user_id: int,
    role: str,
    secret_key: str,
    ttl_min: int = 15,
    algorithm: str = "HS256",
) -> str:
    """Create signed short-lived JWT access token."""
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "role": str(role),
        "typ": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ttl_min)).timestamp()),
    }
    return jwt.encode(payload, secret_key, algorithm=algorithm)


def decode_access_token(
    token: str,
    secret_key: str,
    algorithm: str = "HS256",
) -> dict:
    """Decode and validate JWT access token, distinguishing expiry from invalid tokens."""
    try:
        payload = jwt.decode(token, secret_key, algorithms=[algorithm])
    except jwt.ExpiredSignatureError as exc:
        raise unauthorized(ERR_TOKEN_EXPIRED, "Token dostępu wygasł.") from exc
    except jwt.PyJWTError as exc:
        raise unauthorized(ERR_TOKEN_INVALID, "Nieprawidłowy token dostępu.") from exc

    if payload.get("typ") != "access" or not str(payload.get("sub", "")).isdigit():
        raise unauthorized(ERR_TOKEN_INVALID, "Nieprawidłowy token dostępu.")
    return payload


def generate_refresh_token() -> str:
    """Generate cryptographically strong opaque refresh token."""
    return secrets.token_urlsafe(48)


def hash_refresh_token(raw_token: str) -> str:
    """Compute SHA-256 hex digest for storing refresh token safely."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def set_refresh_cookie(response: Response, token: str, cfg: Settings) -> None:
    response.set_cookie(
        key=cfg.refresh_cookie_name,
        value=token,
        max_age=cfg.jwt_refresh_ttl_days * 86400,
        httponly=True,
        secure=cfg.cookie_secure,
        samesite=cfg.cookie_samesite,
        path="/api/v1/auth",
    )


def clear_refresh_cookie(response: Response, cfg: Settings) -> None:
    response.delete_cookie(
        key=cfg.refresh_cookie_name,
        httponly=True,
        secure=cfg.cookie_secure,
        samesite=cfg.cookie_samesite,
        path="/api/v1/auth",
    )


def normalize_and_validate_nip(raw_nip: str) -> str:
    """Normalize and validate Polish 10-digit NIP checksum."""
    cleaned = re.sub(r"[\s-]+", "", raw_nip.strip())
    if not re.fullmatch(r"\d{10}", cleaned):
        raise unprocessable(
            ERR_NIP_INVALID,
            "Nieprawidłowy numer NIP (wymagane dokładnie 10 cyfr).",
            {"nip": "Wymagane 10 cyfr."},
        )
    checksum = (
        sum(
            weight * int(digit)
            for weight, digit in zip(_NIP_WEIGHTS, cleaned[:9], strict=True)
        )
        % 11
    )
    if checksum == 10 or checksum != int(cleaned[9]):
        raise unprocessable(
            ERR_NIP_INVALID,
            "Nieprawidłowy numer NIP (błędna suma kontrolna).",
            {"nip": "Błędna suma kontrolna NIP."},
        )
    return cleaned


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    cfg: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
):
    from app.modules.identity.models import User

    if credentials is None or not credentials.credentials:
        return None
    payload = decode_access_token(
        credentials.credentials,
        secret_key=cfg.jwt_secret_key,
        algorithm=cfg.jwt_algorithm,
    )
    user_id = int(payload["sub"])
    user = db.query(User).filter(User.id == user_id).first()
    if user is None or not user.is_active:
        raise unauthorized(ERR_USER_INACTIVE, "Konto użytkownika jest nieaktywne lub nie istnieje.")
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    cfg: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
):
    if credentials is None or not credentials.credentials:
        raise unauthorized(ERR_AUTH_REQUIRED, "Wymagane uwierzytelnienie.")
    user = get_optional_user(credentials=credentials, cfg=cfg, db=db)
    if user is None:
        raise unauthorized(ERR_AUTH_REQUIRED, "Wymagane uwierzytelnienie.")
    return user


def require_roles(*allowed_roles: UserRole):
    allowed = {role.value for role in allowed_roles}

    def _dependency(current_user=Depends(get_current_user)):
        if current_user.role not in allowed:
            raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do wykonania tej operacji.")
        return current_user

    return _dependency
