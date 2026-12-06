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
            "title": "Pilne turbo do regeneracji starsze",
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


def test_service_listing_remains_active_after_proposal_completion(client, create_user):
    service_author = create_user(
        email="serwis-usluga@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="ElektroDiag",
        nip="1234563218",
    )
    proposer = create_user(
        email="klient-usluga@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.PRIVATE,
        company_name=None,
    )
    h_author = login_and_get_headers(client, service_author.email, "StrongPassword123")
    h_prop = login_and_get_headers(client, proposer.email, "StrongPassword123")

    service_resp = client.post(
        "/api/v1/listings",
        headers=h_author,
        json={
            "listing_type": "SERVICE",
            "part_category": "WORKSHOP_SERVICE",
            "condition": "NOT_APPLICABLE",
            "title": "Kodowanie sterowników ECU VAG",
            "settlement_mode": "BARTER_WITH_CASH",
            "estimated_value_grosze": 30000,
            "condition_checklist": {
                "provides_invoice": True,
                "mobile_service": False,
                "estimated_lead_time_days": 1,
                "warranty_months": 12,
            },
        },
    )
    assert service_resp.status_code == 201, service_resp.text
    service_id = service_resp.json()["id"]

    prop = client.post(
        f"/api/v1/listings/{service_id}/proposals",
        headers=h_prop,
        json={
            "offered_summary": "Przekażę alternator do regeneracji + dopłata",
            "settlement_mode": "BARTER_ONLY",
        },
    )
    assert prop.status_code == 201, prop.text
    prop_id = prop.json()["id"]

    assert (
        client.post(
            f"/api/v1/proposals/{prop_id}/respond",
            headers=h_author,
            json={"action": "ACCEPT"},
        ).status_code
        == 200
    )
    c1 = client.post(f"/api/v1/proposals/{prop_id}/confirm-completion", headers=h_prop)
    assert c1.status_code == 200
    c2 = client.post(f"/api/v1/proposals/{prop_id}/confirm-completion", headers=h_author)
    assert c2.status_code == 200
    assert c2.json()["status"] == "COMPLETED"

    service_after = client.get(f"/api/v1/listings/{service_id}").json()
    assert service_after["status"] == "ACTIVE"


def test_new_user_initial_trust_score_matches_live_calculation(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "spojny-trust@autocore.pl",
            "password": "StrongPassword123",
            "account_type": "PRIVATE",
            "display_name": "Jan Spójny",
            "city": "Gliwice",
        },
    )
    assert reg.status_code == 201, reg.text
    data = reg.json()
    assert data["user"]["trust_score"] == 39

    trust = client.get(
        "/api/v1/users/me/trust",
        headers={"Authorization": f"Bearer {data['access_token']}"},
    )
    assert trust.status_code == 200
    assert trust.json()["trust_score"] == 39


def test_city_lookup_prevents_zero_distance_across_cities(client):
    reg_katowice = client.post(
        "/api/v1/auth/register",
        json={
            "account_type": "PRIVATE",
            "email": "geo_ktw@autocore.pl",
            "password": "Password123!",
            "display_name": "Kierowca Katowice",
            "city": "Katowice",
        },
    )
    assert reg_katowice.status_code == 201, reg_katowice.text
    ktw_user = reg_katowice.json()["user"]
    ktw_headers = {"Authorization": f"Bearer {reg_katowice.json()['access_token']}"}

    reg_warsaw = client.post(
        "/api/v1/auth/register",
        json={
            "account_type": "PRIVATE",
            "email": "geo_waw@autocore.pl",
            "password": "Password123!",
            "display_name": "Kierowca Warszawa",
            "city": "Warszawa",
        },
    )
    assert reg_warsaw.status_code == 201, reg_warsaw.text
    waw_headers = {"Authorization": f"Bearer {reg_warsaw.json()['access_token']}"}

    assert ktw_user["location_lat"] != reg_warsaw.json()["user"]["location_lat"]

    created = client.post(
        "/api/v1/listings",
        headers=waw_headers,
        json={
            "listing_type": "PART_WORKING",
            "part_category": "ALTERNATOR",
            "condition": "USED_WORKING",
            "title": "Alternator Bosch 140A Warszawa",
            "description": "Sprawny alternator po demontażu z auta w Warszawie.",
            "status": "ACTIVE",
            "settlement_mode": "BARTER_WITH_CASH",
            "estimated_value_grosze": 45000,
            "fulfillment_mode": "LOCAL_PICKUP",
            "city": "Warszawa",
            "condition_checklist": {
                "tested_on_bench": True,
                "original_packaging": False,
                "minor_cosmetic_wear": False,
            },
        },
    )
    assert created.status_code == 201, created.text
    listing_id = created.json()["id"]

    feed = client.get("/api/v1/listings", headers=ktw_headers)
    assert feed.status_code == 200
    matched = next(item for item in feed.json()["items"] if item["id"] == listing_id)
    assert matched["distance_km"] > 200


def test_polish_city_validation_autocomplete_and_profile_recalculation(client):
    suggest = client.get("/api/v1/locations/cities", params={"q": "war"})
    assert suggest.status_code == 200
    assert "Warszawa" in suggest.json()["items"]
    assert suggest.json()["exact_match"] is False

    exact = client.get("/api/v1/locations/cities", params={"q": "warszawa"})
    assert exact.status_code == 200
    assert exact.json()["exact_match"] is True
    assert exact.json()["canonical_city"] == "Warszawa"

    bad_reg = client.post(
        "/api/v1/auth/register",
        json={
            "account_type": "PRIVATE",
            "email": "wygibasy@autocore.pl",
            "password": "Password123!",
            "display_name": "Test Wygibas",
            "city": "Wygibasy123",
        },
    )
    assert bad_reg.status_code == 422

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "account_type": "PRIVATE",
            "email": "zakopane_test@autocore.pl",
            "password": "Password123!",
            "display_name": "Adam Góral",
            "city": "katowice",
        },
    )
    assert reg.status_code == 201
    user = reg.json()["user"]
    assert user["city"] == "Katowice"
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    bad_prof = client.put(
        "/api/v1/users/me",
        headers=headers,
        json={"city": "Nibylandia"},
    )
    assert bad_prof.status_code == 422

    prof = client.put(
        "/api/v1/users/me",
        headers=headers,
        json={"city": "zakopane"},
    )
    assert prof.status_code == 200
    updated = prof.json()
    assert updated["city"] == "Zakopane"
    assert updated["location_lat"] != user["location_lat"]
    assert abs(updated["location_lat"] - 49.299) < 0.05

    ambiguous = client.get("/api/v1/locations/cities", params={"q": "Bargłówka"})
    assert ambiguous.status_code == 200
    assert ambiguous.json()["exact_match"] is False
    assert ambiguous.json()["ambiguous"] is True
    assert "Bargłówka (śląskie)" in ambiguous.json()["items"]
    assert "Bargłówka (podlaskie)" in ambiguous.json()["items"]

    with_postal = client.get(
        "/api/v1/locations/cities",
        params={"q": "Bargłówka", "postal_code": "44-100"},
    )
    assert with_postal.status_code == 200
    assert with_postal.json()["exact_match"] is True
    assert with_postal.json()["canonical_city"] == "Bargłówka (śląskie)"

    prof_barg = client.put(
        "/api/v1/users/me",
        headers=headers,
        json={"city": "Bargłówka (śląskie)"},
    )
    assert prof_barg.status_code == 200
    assert prof_barg.json()["city"] == "Bargłówka (śląskie)"
    assert abs(prof_barg.json()["location_lat"] - 50.2276) < 0.02

    created = client.post(
        "/api/v1/listings",
        headers=headers,
        json={
            "listing_type": "PART_WORKING",
            "part_category": "TURBOCHARGER",
            "condition": "USED_WORKING",
            "title": "Testowa turbina przed edycją",
            "description": "",
            "status": "ACTIVE",
            "settlement_mode": "BARTER_WITH_CASH",
            "estimated_value_grosze": 50000,
            "fulfillment_mode": "BOTH",
            "city": "Kraków",
            "condition_checklist": {"tested_on_bench": True},
        },
    )
    assert created.status_code == 201, created.text
    listing_id = created.json()["id"]

    edited = client.put(
        f"/api/v1/listings/{listing_id}",
        headers=headers,
        json={"title": "Zmieniony tytuł w edycji", "city": "Kraków"},
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["title"] == "Zmieniony tytuł w edycji"
    assert edited.json()["city"] == "Kraków"
