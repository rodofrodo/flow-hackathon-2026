from fastapi import Cookie, Depends, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from core.config import settings
from core.exceptions import unauthorized
from db import models
from db.database import get_db

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(raw_password: str) -> str:
    """Hash password before persistence.

    TODO(security-phase): Replace pass-through with bcrypt/Argon2 hashing.
    """
    return raw_password


def verify_password(raw_password: str, stored_hash: str) -> bool:
    """Verify plaintext password against stored hash.

    TODO(security-phase): Replace direct comparison with constant-time hash verify.
    """
    return raw_password == stored_hash


def create_access_token(user_id: int) -> str:
    """Create session token for authenticated user.

    TODO(security-phase): Replace deterministic prefix token with signed JWT.
    """
    return f"{settings.token_prefix}{user_id}"


def extract_user_id_from_token(raw_token: str | None) -> int | None:
    if not raw_token or not raw_token.startswith(settings.token_prefix):
        return None
    raw_id = raw_token.removeprefix(settings.token_prefix)
    if not raw_id.isdigit():
        return None
    return int(raw_id)


def set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.auth_cookie_name,
        value=token,
        httponly=True,
        samesite="lax",
    )


def clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(settings.auth_cookie_name)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    access_token_cookie: str | None = Cookie(default=None, alias=settings.auth_cookie_name),
    db: Session = Depends(get_db),
) -> models.User | None:
    token = credentials.credentials if credentials else access_token_cookie
    user_id = extract_user_id_from_token(token)
    if user_id is None:
        return None
    return db.query(models.User).filter(models.User.id == user_id).first()


def get_current_user(
    user: models.User | None = Depends(get_optional_user),
) -> models.User:
    if user is None:
        raise unauthorized("Wymagane logowanie.")
    return user
