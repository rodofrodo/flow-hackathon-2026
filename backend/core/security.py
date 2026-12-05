import hashlib
import hmac
import os
import secrets
import time

from fastapi import Cookie, Depends, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from core.config import settings
from core.exceptions import unauthorized
from db import models
from db.database import get_db

bearer_scheme = HTTPBearer(auto_error=False)

# Bez SECRET_KEY w .env klucz jest losowy i restart serwera wylogowuje wszystkich.
SECRET_KEY = (os.getenv("SECRET_KEY") or secrets.token_hex(32)).encode()
TOKEN_TTL_SECONDS = 60 * 60 * 24


def hash_password(raw_password: str) -> str:
    """Hash password with scrypt and a random salt: scrypt$salt$hash."""
    salt = os.urandom(16)
    digest = hashlib.scrypt(raw_password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(raw_password: str, stored_hash: str) -> bool:
    """Verify password against a stored scrypt hash in constant time."""
    try:
        scheme, salt_hex, digest_hex = stored_hash.split("$")
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except ValueError:
        return False
    digest = hashlib.scrypt(raw_password.encode(), salt=salt, n=2**14, r=8, p=1)
    return hmac.compare_digest(digest, expected)


def _sign(payload: str) -> str:
    return hmac.new(SECRET_KEY, payload.encode(), hashlib.sha256).hexdigest()


def create_access_token(user_id: int) -> str:
    """Signed token: user_id.expires_at.signature."""
    payload = f"{user_id}.{int(time.time()) + TOKEN_TTL_SECONDS}"
    return f"{payload}.{_sign(payload)}"


def extract_user_id_from_token(raw_token: str | None) -> int | None:
    """Return user id only for a correctly signed, unexpired token."""
    if not raw_token or not raw_token.isascii():
        return None
    try:
        user_id, expires_at, signature = raw_token.split(".")
        if not hmac.compare_digest(signature, _sign(f"{user_id}.{expires_at}")):
            return None
        if int(expires_at) < time.time():
            return None
        return int(user_id)
    except ValueError:
        return None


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