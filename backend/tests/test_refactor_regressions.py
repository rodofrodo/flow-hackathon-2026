from datetime import UTC, datetime, timedelta

from sqlalchemy.exc import OperationalError

from app.core.enums import AccountType, VerificationStatus
from app.core.errors import ERR_DB_UNAVAILABLE, ERR_NOT_FOUND
from app.core.geo import format_grosze_pln, haversine_km
from app.seed import seed_demo_data
from tests.conftest import login_and_get_headers


def test_format_grosze_pln_handles_negative_zero_and_positive():
    assert format_grosze_pln(0) == "0,00 zł"
    assert format_grosze_pln(50) == "0,50 zł"
    assert format_grosze_pln(12345) == "123,45 zł"
    assert format_grosze_pln(-50) == "-0,50 zł"
    assert format_grosze_pln(-150) == "-1,50 zł"


def test_haversine_km_antipodal_and_missing_coords():
    assert haversine_km(None, 18.0, 50.0, 18.0) is None
    dist = haversine_km(0.0, 0.0, 0.0, 180.0)
    assert dist is not None
    assert dist > 20000.0


def test_media_invalid_uuid_returns_404(client):
    resp = client.get("/api/v1/media/not-a-valid-uuid")
    assert resp.status_code == 404
    assert resp.json()["error_code"] == ERR_NOT_FOUND


def test_health_returns_503_when_db_unavailable(client, monkeypatch):
    from sqlalchemy.orm import Session

    def _fail_execute(*_args, **_kwargs):
        raise OperationalError("SELECT 1", {}, Exception("db down"))

    monkeypatch.setattr(Session, "execute", _fail_execute)
    resp = client.get("/api/v1/health")
    assert resp.status_code == 503
    payload = resp.json()
    assert payload["status"] == "error"
    assert payload["database"] == "unavailable"
    assert payload["error_code"] == ERR_DB_UNAVAILABLE


def test_search_urgent_first_with_max_distance_km(client, create_user):
    user = create_user(
        email="urgent-sort@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="TurboSort",
        nip="1234563218",
        verification_status=VerificationStatus.BUSINESS_VERIFIED,
        city="Gliwice",
        location_lat=50.2945,
        location_lng=18.6714,
    )
    headers = login_and_get_headers(client, user.email, "StrongPassword123")
    until = (datetime.now(UTC) + timedelta(days=2)).isoformat()

    urgent_resp = client.post(
        "/api/v1/listings",
        headers=headers,
        json={
            "listing_type": "PART_CORE",
            "part_category": "TURBOCHARGER",
            "condition": "CORE_COMPLETE",
            "title": "Pilny rdzeń turbo starszy",
            "estimated_value_grosze": 40000,
            "urgency_mode": "URGENT",
            "available_until": until,
            "fulfillment_mode": "LOCAL_PICKUP",
            "condition_checklist": {"housing_intact": True, "is_complete": True},
        },
    )
    assert urgent_resp.status_code == 201, urgent_resp.text
    urgent_id = urgent_resp.json()["id"]

    flexible_resp = client.post(
        "/api/v1/listings",
        headers=headers,
        json={
            "listing_type": "PART_CORE",
            "part_category": "ALTERNATOR",
            "condition": "CORE_COMPLETE",
            "title": "Nowsze ogłoszenie flexible",
            "estimated_value_grosze": 30000,
            "urgency_mode": "FLEXIBLE",
            "fulfillment_mode": "LOCAL_PICKUP",
            "condition_checklist": {"housing_intact": True, "is_complete": True},
        },
    )
    assert flexible_resp.status_code == 201, flexible_resp.text

    feed = client.get(
        "/api/v1/listings",
        params={
            "sort": "URGENT_FIRST",
            "max_distance_km": 100,
            "lat": 50.2945,
            "lng": 18.6714,
        },
    )
    assert feed.status_code == 200
    items = feed.json()["items"]
    assert len(items) == 2
    assert items[0]["id"] == urgent_id


def test_repeat_confirm_completion_does_not_duplicate_system_message(client, db_session):
    seed_demo_data(db_session)
    proposer_headers = login_and_get_headers(client, "serwis@vag-zabrze.pl", "AutoCoreDemo123!")
    author_headers = login_and_get_headers(client, "biuro@turbosilesia.pl", "AutoCoreDemo123!")

    # Target active listing from proposer to create a new PENDING -> ACCEPTED proposal
    my_listings = client.get("/api/v1/listings/mine", headers=proposer_headers).json()
    target_id = my_listings[0]["id"]

    created = client.post(
        f"/api/v1/listings/{target_id}/proposals",
        headers=author_headers,
        json={
            "offered_summary": "Usługa regeneracji z wyważeniem",
            "settlement_mode": "BARTER_ONLY",
            "cash_adjustment_grosze": 0,
            "cash_payer": "NONE",
        },
    )
    assert created.status_code == 201, created.text
    prop_id = created.json()["id"]

    acc = client.post(
        f"/api/v1/proposals/{prop_id}/respond",
        headers=proposer_headers,
        json={"action": "ACCEPT"},
    )
    assert acc.status_code == 200

    first_confirm = client.post(
        f"/api/v1/proposals/{prop_id}/confirm-completion",
        headers=author_headers,
    )
    assert first_confirm.status_code == 200
    msg_count_after_first = len(first_confirm.json()["messages"])

    repeat_confirm = client.post(
        f"/api/v1/proposals/{prop_id}/confirm-completion",
        headers=author_headers,
    )
    assert repeat_confirm.status_code == 200
    assert len(repeat_confirm.json()["messages"]) == msg_count_after_first
