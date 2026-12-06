from datetime import UTC, datetime, timedelta

import jwt
import pytest
from pydantic import ValidationError

from app.core.config import DEV_JWT_SECRET, Settings
from app.core.enums import AccountType, UserRole
from app.modules.identity.models import RefreshToken, User
from tests.conftest import TEST_JWT_SECRET, login_and_get_headers


def test_register_private_and_business_success(client):
    priv_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "kierowca@example.pl",
            "password": "StrongPassword123",
            "account_type": "PRIVATE",
            "display_name": "Piotr Zieliński",
            "city": "Gliwice",
        },
    )
    assert priv_resp.status_code == 201, priv_resp.text
    priv_body = priv_resp.json()
    assert priv_body["access_token"]
    assert priv_body["user"]["account_type"] == "PRIVATE"
    assert priv_body["user"]["verification_status"] == "UNVERIFIED"
    assert priv_body["user"]["trust_tier"] == "NEW"
    assert priv_body["user"]["trust_score"] == 36
    assert "refresh_token" in priv_resp.cookies

    bad_nip_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "zlynip@warsztat.pl",
            "password": "StrongPassword123",
            "account_type": "BUSINESS",
            "display_name": "Marek Kowalski",
            "company_name": "Auto-Turbo Kowalski",
            "nip": "123-456-32-19",
            "city": "Zabrze",
        },
    )
    assert bad_nip_resp.status_code == 422
    assert bad_nip_resp.json()["error_code"] == "ERR_NIP_INVALID"

    biz_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "biuro@autoturbo.pl",
            "password": "StrongPassword123",
            "account_type": "BUSINESS",
            "display_name": "Marek Kowalski",
            "company_name": "Auto-Turbo Kowalski Sp. z o.o.",
            "nip": "123-456-32-18",
            "city": "Zabrze",
        },
    )
    assert biz_resp.status_code == 201, biz_resp.text
    biz_body = biz_resp.json()
    assert biz_body["user"]["account_type"] == "BUSINESS"
    assert biz_body["user"]["nip"] == "1234563218"
    assert biz_body["user"]["verification_status"] == "UNVERIFIED"
    assert biz_body["user"]["trust_tier"] == "NEW"
    assert biz_body["user"]["trust_score"] == 36


def test_password_stored_as_argon2id_hash(client, db_session):
    raw_password = "SuperTajneHaslo99!"
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "hashcheck@example.pl",
            "password": raw_password,
            "account_type": "PRIVATE",
            "display_name": "Anna Nowak",
            "city": "Katowice",
        },
    )
    assert resp.status_code == 201
    user = db_session.query(User).filter(User.email == "hashcheck@example.pl").first()
    assert user is not None
    assert user.password_hash.startswith("$argon2id$")
    assert user.password_hash != raw_password
    assert "password_hash" not in resp.json()["user"]


def test_register_duplicate_email_returns_err_code(client):
    payload = {
        "email": "Jan.Kowalski@Warsztat.pl",
        "password": "StrongPassword123",
        "account_type": "PRIVATE",
        "display_name": "Jan Kowalski",
        "city": "Gliwice",
    }
    first = client.post("/api/v1/auth/register", json=payload)
    assert first.status_code == 201

    second = client.post(
        "/api/v1/auth/register",
        json={**payload, "email": "jan.kowalski@warsztat.pl"},
    )
    assert second.status_code == 409
    assert second.json()["error_code"] == "ERR_EMAIL_ALREADY_EXISTS"


def test_login_success_and_invalid_credentials(client, create_user):
    create_user(
        email="mechanik@warsztat.pl",
        password="CorrectPassword123",
        account_type=AccountType.BUSINESS,
    )

    ok_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "mechanik@warsztat.pl", "password": "CorrectPassword123"},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["access_token"]

    bad_pass_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "mechanik@warsztat.pl", "password": "WrongPassword!"},
    )
    missing_user_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "nieistnieje@warsztat.pl", "password": "WrongPassword!"},
    )
    assert bad_pass_resp.status_code == 401
    assert missing_user_resp.status_code == 401
    assert bad_pass_resp.json()["error_code"] == "ERR_INVALID_CREDENTIALS"
    assert missing_user_resp.json()["error_code"] == "ERR_INVALID_CREDENTIALS"


def test_me_requires_valid_jwt(client, create_user):
    user = create_user(email="jwtuser@warsztat.pl", password="JwtPassword123")
    headers = login_and_get_headers(client, "jwtuser@warsztat.pl", "JwtPassword123")

    ok = client.get("/api/v1/users/me", headers=headers)
    assert ok.status_code == 200
    assert ok.json()["email"] == "jwtuser@warsztat.pl"

    missing = client.get("/api/v1/users/me")
    assert missing.status_code == 401
    assert missing.json()["error_code"] == "ERR_AUTH_REQUIRED"

    tampered = client.get(
        "/api/v1/users/me",
        headers={"Authorization": "Bearer niepoprawny.token.jwt"},
    )
    assert tampered.status_code == 401
    assert tampered.json()["error_code"] == "ERR_TOKEN_INVALID"

    expired_token = jwt.encode(
        {
            "sub": str(user.id),
            "role": user.role,
            "typ": "access",
            "iat": int((datetime.now(UTC) - timedelta(hours=2)).timestamp()),
            "exp": int((datetime.now(UTC) - timedelta(minutes=1)).timestamp()),
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    expired = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired.status_code == 401
    assert expired.json()["error_code"] == "ERR_TOKEN_EXPIRED"


def test_refresh_token_rotation_and_reuse_detection(client, db_session, create_user):
    user = create_user(email="rotacja@warsztat.pl", password="RotatePassword123")
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "rotacja@warsztat.pl", "password": "RotatePassword123"},
    )
    assert login_resp.status_code == 200
    first_refresh = login_resp.cookies.get("refresh_token")
    assert first_refresh

    refresh_resp = client.post("/api/v1/auth/refresh")
    assert refresh_resp.status_code == 200
    second_refresh = refresh_resp.cookies.get("refresh_token")
    assert second_refresh
    assert second_refresh != first_refresh

    # Atak replay z użyciem starego, już zrotowanego refresh tokena
    client.cookies.set("refresh_token", first_refresh)
    replay_resp = client.post("/api/v1/auth/refresh")
    assert replay_resp.status_code == 401
    assert replay_resp.json()["error_code"] == "ERR_REFRESH_REUSE_DETECTED"

    # Cała rodzina sesji (łącznie z second_refresh) musi zostać unieważniona
    active_tokens = (
        db_session.query(RefreshToken)
        .filter(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .count()
    )
    assert active_tokens == 0

    client.cookies.set("refresh_token", second_refresh)
    after_revoke_resp = client.post("/api/v1/auth/refresh")
    assert after_revoke_resp.status_code == 401


def test_logout_revokes_refresh_token_and_clears_cookie(client, create_user):
    create_user(email="wyloguj@warsztat.pl", password="LogoutPassword123")
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "wyloguj@warsztat.pl", "password": "LogoutPassword123"},
    )
    assert login_resp.status_code == 200
    saved_refresh = login_resp.cookies.get("refresh_token")
    assert saved_refresh

    logout_resp = client.post("/api/v1/auth/logout")
    assert logout_resp.status_code == 200
    assert logout_resp.json() == {"status": "ok"}

    # Nawet jeśli klient ręcznie wyśle stary refresh token, nie powinien już zadziałać
    client.cookies.set("refresh_token", saved_refresh)
    refresh_after_logout = client.post("/api/v1/auth/refresh")
    assert refresh_after_logout.status_code == 401


def test_update_profile_validation_and_verification_reset(client, create_user):
    business_user = create_user(
        email="firma@autocore.pl",
        password="BusinessPassword123",
        role=UserRole.USER,
        account_type=AccountType.BUSINESS,
        display_name="Jan Kowalski",
        company_name="TurboSerwis Gliwice",
        nip="1234563218",
    )
    create_user(
        email="admin2@autocore.pl",
        password="AdminPassword123",
        role=UserRole.ADMIN,
        display_name="Administrator",
        company_name=None,
    )
    admin_headers = login_and_get_headers(client, "admin2@autocore.pl", "AdminPassword123")
    verify_resp = client.patch(
        f"/api/v1/admin/users/{business_user.id}/verification",
        headers=admin_headers,
        json={"verification_status": "BUSINESS_VERIFIED"},
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["verification_status"] == "BUSINESS_VERIFIED"

    user_headers = login_and_get_headers(client, "firma@autocore.pl", "BusinessPassword123")

    blank_name = client.put(
        "/api/v1/users/me",
        headers=user_headers,
        json={"display_name": "   "},
    )
    assert blank_name.status_code == 422

    blank_company = client.put(
        "/api/v1/users/me",
        headers=user_headers,
        json={"company_name": "   "},
    )
    assert blank_company.status_code == 422

    safe_update = client.put(
        "/api/v1/users/me",
        headers=user_headers,
        json={"bio": "Specjalizacja w regeneracji turbin.", "city": "Zabrze"},
    )
    assert safe_update.status_code == 200
    assert safe_update.json()["verification_status"] == "BUSINESS_VERIFIED"
    assert safe_update.json()["verified_at"] is not None

    nip_change = client.put(
        "/api/v1/users/me",
        headers=user_headers,
        json={"nip": "526-025-09-95"},
    )
    assert nip_change.status_code == 200
    assert nip_change.json()["nip"] == "5260250995"
    assert nip_change.json()["verification_status"] == "UNVERIFIED"
    assert nip_change.json()["verified_at"] is None

    reverify = client.patch(
        f"/api/v1/admin/users/{business_user.id}/verification",
        headers=admin_headers,
        json={"verification_status": "BUSINESS_VERIFIED"},
    )
    assert reverify.status_code == 200

    company_change = client.put(
        "/api/v1/users/me",
        headers=user_headers,
        json={"company_name": "Inny Warsztat Sp. z o.o."},
    )
    assert company_change.status_code == 200
    assert company_change.json()["company_name"] == "Inny Warsztat Sp. z o.o."
    assert company_change.json()["verification_status"] == "UNVERIFIED"
    assert company_change.json()["verified_at"] is None


def test_production_settings_reject_insecure_defaults():
    with pytest.raises(ValidationError):
        Settings(app_env="production", cookie_secure=True, jwt_secret_key=DEV_JWT_SECRET)

    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            cookie_secure=False,
            jwt_secret_key="a-very-strong-production-secret-key-at-least-32-chars",
        )

    prod_ok = Settings(
        app_env="production",
        cookie_secure=True,
        jwt_secret_key="a-very-strong-production-secret-key-at-least-32-chars",
    )
    assert prod_ok.app_env == "production"
