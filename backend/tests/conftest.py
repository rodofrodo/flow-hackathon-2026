import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

import app.modules.identity.models
import app.modules.listings.models
import app.modules.media.models
import app.modules.reputation.models
import app.modules.transactions.models  # noqa: F401
from app.core.config import Settings
from app.core.database import Base, create_db_engine, get_db
from app.core.enums import (
    INITIAL_TRUST_SCORE,
    AccountType,
    TrustTier,
    UserRole,
    VerificationStatus,
)
from app.core.security import hash_password
from app.main import create_app
from app.modules.identity.models import User
from app.seed import seed_reference_catalogs

TEST_JWT_SECRET = "test-jwt-secret-key-at-least-32-characters-long"


@pytest.fixture()
def test_settings(tmp_path) -> Settings:
    media_dir = tmp_path / "media_storage"
    media_dir.mkdir(parents=True, exist_ok=True)
    return Settings(
        database_url=os.getenv("TEST_DATABASE_URL", "sqlite:///:memory:"),
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_access_ttl_min=15,
        jwt_refresh_ttl_days=14,
        cors_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        cookie_secure=False,
        cookie_samesite="lax",
        media_storage_dir=str(media_dir),
    )


@pytest.fixture()
def db_engine(test_settings: Settings):
    engine = create_db_engine(test_settings.database_url)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    SessionTesting = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    seed_session = SessionTesting()
    try:
        seed_reference_catalogs(seed_session)
    finally:
        seed_session.close()
    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture()
def db_session(db_engine):
    SessionTesting = sessionmaker(bind=db_engine, autocommit=False, autoflush=False)
    session = SessionTesting()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(db_engine, test_settings: Settings):
    SessionTesting = sessionmaker(bind=db_engine, autocommit=False, autoflush=False)
    app = create_app(settings_override=test_settings)

    def _override_get_db():
        db = SessionTesting()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def create_user(db_session):
    def _factory(
        *,
        email: str = "warsztat@autocore.pl",
        password: str = "BezpieczneHaslo123!",
        role: UserRole = UserRole.USER,
        account_type: AccountType = AccountType.BUSINESS,
        display_name: str = "Jan Mechanik",
        company_name: str | None = "TurboSerwis Gliwice",
        nip: str | None = None,
        city: str = "Gliwice",
        location_lat: float = 50.2945,
        location_lng: float = 18.6714,
        supports_shipping: bool = True,
        service_radius_km: int = 50,
        verification_status: VerificationStatus = VerificationStatus.UNVERIFIED,
        is_active: bool = True,
    ) -> User:
        user = User(
            email=email.lower(),
            password_hash=hash_password(password),
            role=role.value,
            account_type=account_type.value,
            display_name=display_name,
            company_name=company_name,
            nip=nip,
            city=city,
            location_lat=location_lat,
            location_lng=location_lng,
            supports_shipping=supports_shipping,
            service_radius_km=service_radius_km,
            verification_status=verification_status.value,
            trust_score=INITIAL_TRUST_SCORE,
            trust_tier=TrustTier.NEW.value,
            is_active=is_active,
        )
        db_session.add(user)
        db_session.commit()
        db_session.refresh(user)
        return user

    return _factory


def login_and_get_headers(client: TestClient, email: str, password: str) -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
