from datetime import UTC, datetime, timedelta

from app.core.enums import AccountType, ListingStatus, VerificationStatus
from app.modules.listings.models import Listing
from tests.conftest import login_and_get_headers


def test_search_filters_b2b_oem_shipping_and_urgent_expiry(client, db_session, create_user):
    # Workshop in Gliwice (50.2945, 18.6714)
    biz = create_user(
        email="b2b@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="TurboGliwice",
        nip="1234563218",
        verification_status=VerificationStatus.BUSINESS_VERIFIED,
        city="Gliwice",
        location_lat=50.2945,
        location_lng=18.6714,
    )
    # Private user in Warsaw (~250 km away)
    priv = create_user(
        email="priv@example.pl",
        password="StrongPassword123",
        account_type=AccountType.PRIVATE,
        company_name=None,
        city="Warszawa",
        location_lat=52.2297,
        location_lng=21.0122,
    )

    biz_headers = login_and_get_headers(client, "b2b@autocore.pl", "StrongPassword123")
    priv_headers = login_and_get_headers(client, "priv@example.pl", "StrongPassword123")

    # B2B listing in Gliwice with shipping & alt OEM
    l_biz = client.post(
        "/api/v1/listings",
        headers=biz_headers,
        json={
            "listing_type": "PART_WORKING",
            "part_category": "TURBOCHARGER",
            "condition": "REMANUFACTURED",
            "title": "Turbina regenerowana 2.0 TDI",
            "estimated_value_grosze": 130000,
            "oem_number": "03L 253 010 G",
            "fulfillment_mode": "SHIPPING",
            "condition_checklist": {
                "tested_on_bench": True,
                "warranty_days": 365,
                "original_packaging": False,
                "minor_cosmetic_wear": False,
            },
            "oem_refs": [{"oem_number": "785448-5005S", "ref_type": "SUPPLIER"}],
        },
    ).json()

    # Private listing in Warsaw with LOCAL_PICKUP (excluded by 50 km filter)
    l_priv_local = client.post(
        "/api/v1/listings",
        headers=priv_headers,
        json={
            "listing_type": "PART_CORE",
            "part_category": "ALTERNATOR",
            "condition": "CORE_COMPLETE",
            "title": "Alternator do regeneracji Warszawa odbiór osobisty",
            "estimated_value_grosze": 20000,
            "fulfillment_mode": "LOCAL_PICKUP",
            "condition_checklist": {"housing_intact": True, "is_complete": True},
        },
    ).json()

    # Private listing in Warsaw WITH SHIPPING (must NOT be rejected by max_distance_km!)
    l_priv_ship = client.post(
        "/api/v1/listings",
        headers=priv_headers,
        json={
            "listing_type": "PART_CORE",
            "part_category": "INJECTOR",
            "condition": "CORE_COMPLETE",
            "title": "Wtryskiwacz do regeneracji z wysyłką cała Polska",
            "estimated_value_grosze": 30000,
            "fulfillment_mode": "SHIPPING",
            "condition_checklist": {"housing_intact": True, "is_complete": True},
        },
    ).json()

    # Expired URGENT listing inserted directly in DB to simulate past deadline
    expired_listing = Listing(
        author_id=biz.id,
        listing_type="PART_CORE",
        part_category="DPF_FAP",
        condition="CORE_COMPLETE",
        title="Pilny wygasły filtr DPF",
        status=ListingStatus.ACTIVE.value,
        settlement_mode="BARTER_WITH_CASH",
        estimated_value_grosze=40000,
        condition_checklist={"housing_intact": True, "is_complete": True},
        urgency_mode="URGENT",
        available_until=datetime.now(UTC) - timedelta(hours=1),
        fulfillment_mode="BOTH",
        city="Gliwice",
        location_lat=50.2945,
        location_lng=18.6714,
        created_at=datetime.now(UTC) - timedelta(hours=5),
        updated_at=datetime.now(UTC) - timedelta(hours=5),
    )
    db_session.add(expired_listing)
    db_session.commit()

    # 1. All active listings (expired urgent is auto-expired and excluded!)
    feed_all = client.get("/api/v1/listings").json()
    ids_all = {item["id"] for item in feed_all["items"]}
    assert {l_biz["id"], l_priv_local["id"], l_priv_ship["id"]} == ids_all
    db_session.refresh(expired_listing)
    assert expired_listing.status == "EXPIRED"

    # 2. One-click B2B filter ("Tylko firmy B2B")
    feed_b2b = client.get("/api/v1/listings", params={"account_type": "BUSINESS"}).json()
    assert [item["id"] for item in feed_b2b["items"]] == [l_biz["id"]]

    # 3. OEM search via punctuation-insensitive ref
    feed_oem = client.get("/api/v1/listings", params={"q": "785448 5005s"}).json()
    assert [item["id"] for item in feed_oem["items"]] == [l_biz["id"]]

    # 4. max_distance_km=50 from Gliwice keeps SHIPPING Warsaw listing, drops LOCAL_PICKUP Warsaw
    feed_dist = client.get(
        "/api/v1/listings",
        params={"max_distance_km": 50, "lat": 50.2945, "lng": 18.6714},
    ).json()
    ids_dist = {item["id"] for item in feed_dist["items"]}
    assert l_biz["id"] in ids_dist
    assert l_priv_ship["id"] in ids_dist
    assert l_priv_local["id"] not in ids_dist
    assert priv.id != biz.id


def test_bilateral_matching_scores_symmetry_higher(client, create_user):
    create_user(
        email="turbo_shop@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="TurboShop",
        nip="1234563218",
        verification_status=VerificationStatus.BUSINESS_VERIFIED,
    )
    create_user(
        email="garage@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="GarazZabrze",
        nip="5250001003",
        city="Zabrze",
        location_lat=50.3249,
        location_lng=18.7857,
    )
    h_turbo = login_and_get_headers(client, "turbo_shop@autocore.pl", "StrongPassword123")
    h_garage = login_and_get_headers(client, "garage@autocore.pl", "StrongPassword123")

    # Garage offers core 03L253010G and wants remanufactured 03L253010G
    client.post(
        "/api/v1/listings",
        headers=h_garage,
        json={
            "listing_type": "PART_CORE",
            "part_category": "TURBOCHARGER",
            "condition": "CORE_COMPLETE",
            "title": "Turbina 03L253010G do regeneracji",
            "estimated_value_grosze": 45000,
            "max_cash_adjustment_grosze": 90000,
            "oem_number": "03L253010G",
            "condition_checklist": {"housing_intact": True, "is_complete": True},
            "wants": [{"want_type": "OEM", "oem_number": "03L253010G"}],
        },
    )

    # Bilateral match: TurboShop offers 03L253010G and wants OEM 03L253010G
    sym = client.post(
        "/api/v1/listings",
        headers=h_turbo,
        json={
            "listing_type": "PART_WORKING",
            "part_category": "TURBOCHARGER",
            "condition": "REMANUFACTURED",
            "title": "Turbina po regeneracji 03L253010G",
            "estimated_value_grosze": 130000,
            "max_cash_adjustment_grosze": 90000,
            "oem_number": "03L 253 010 G",
            "condition_checklist": {
                "tested_on_bench": True,
                "warranty_days": 365,
                "original_packaging": False,
                "minor_cosmetic_wear": False,
            },
            "wants": [{"want_type": "OEM", "oem_number": "03L-253-010-G"}],
        },
    ).json()

    # Non-matching listing: TurboShop offers body part and wants service
    other = client.post(
        "/api/v1/listings",
        headers=h_turbo,
        json={
            "listing_type": "PART_WORKING",
            "part_category": "BODY_LIGHTING",
            "condition": "USED_WORKING",
            "title": "Lampa tylna Golf VI",
            "estimated_value_grosze": 30000,
            "condition_checklist": {
                "tested_on_bench": False,
                "warranty_days": 14,
                "original_packaging": False,
                "minor_cosmetic_wear": True,
            },
            "wants": [{"want_type": "PART_CATEGORY", "part_category": "WORKSHOP_SERVICE"}],
        },
    ).json()

    res = client.get(
        "/api/v1/listings",
        headers=h_garage,
        params={"exclude_mine": "true", "sort": "MATCH"},
    ).json()
    assert len(res["items"]) == 2
    first, second = res["items"][0], res["items"][1]
    assert first["id"] == sym["id"]
    assert second["id"] == other["id"]
    assert first["match_score"] > second["match_score"]
    assert first["score_breakdown"]["symmetry_score"] == 20
    assert first["estimated_cash_delta_grosze"] == 85000
    assert first["cash_payer_hint"] == "PROPOSER"
