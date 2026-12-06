from app.core.enums import AccountType, BusinessSegment, FuelType, PartCategory
from app.modules.identity.models import (
    UserBusinessSegment,
    UserPartSpecialization,
    UserVehicle,
)
from app.seed import seed_demo_data
from tests.conftest import login_and_get_headers


def test_workshop_segments_parts_brands_and_public_profile(client, create_user):
    makes = client.get("/api/v1/vehicle-makes").json()
    vw = next(m for m in makes if m["code"] == "VW")
    audi = next(m for m in makes if m["code"] == "AUDI")
    caps = client.get("/api/v1/capabilities").json()
    comp_diag = next(c for c in caps if c["code"] == "COMPUTER_DIAGNOSTICS")

    workshop = create_user(
        email="regen-workshop@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="TurboTech Śląsk",
        nip="1234563218",
    )
    headers = login_and_get_headers(client, workshop.email, "StrongPassword123")

    # Reject non-specializable categories (WORKSHOP_SERVICE / OTHER)
    bad_resp = client.put(
        "/api/v1/users/me/capabilities",
        headers=headers,
        json={
            "business_segments": [BusinessSegment.REMANUFACTURING.value],
            "part_specializations": [PartCategory.WORKSHOP_SERVICE.value],
            "vehicle_make_ids": [vw["id"]],
            "capabilities": [],
        },
    )
    assert bad_resp.status_code == 422

    ok_resp = client.put(
        "/api/v1/users/me/capabilities",
        headers=headers,
        json={
            "business_segments": [
                BusinessSegment.REMANUFACTURING.value,
                BusinessSegment.ELECTRONICS_DIAGNOSTICS.value,
            ],
            "part_specializations": [
                PartCategory.TURBOCHARGER.value,
                PartCategory.INJECTOR.value,
                PartCategory.ECU_ELECTRONICS.value,
            ],
            "vehicle_make_ids": [vw["id"], audi["id"]],
            "capabilities": [{"capability_id": comp_diag["id"], "proficiency_level": 3}],
        },
    )
    assert ok_resp.status_code == 200, ok_resp.text
    body = ok_resp.json()
    assert set(body["business_segments"]) == {
        BusinessSegment.REMANUFACTURING.value,
        BusinessSegment.ELECTRONICS_DIAGNOSTICS.value,
    }
    assert set(body["part_specializations"]) == {
        PartCategory.TURBOCHARGER.value,
        PartCategory.INJECTOR.value,
        PartCategory.ECU_ELECTRONICS.value,
    }
    assert {b["code"] for b in body["brand_specializations"]} == {"VW", "AUDI"}
    assert body["capabilities"][0]["code"] == "COMPUTER_DIAGNOSTICS"

    get_resp = client.get("/api/v1/users/me/capabilities", headers=headers)
    assert get_resp.status_code == 200
    assert set(get_resp.json()["part_specializations"]) == set(body["part_specializations"])

    pub_resp = client.get(f"/api/v1/users/{workshop.id}")
    assert pub_resp.status_code == 200
    pub = pub_resp.json()
    assert set(pub["business_segments"]) == set(body["business_segments"])
    assert set(pub["part_specializations"]) == set(body["part_specializations"])
    assert pub["vehicles"] == []


def test_private_garage_crud_validation_limit_and_privacy(client, create_user):
    makes = client.get("/api/v1/vehicle-makes").json()
    bmw = next(m for m in makes if m["code"] == "BMW")
    vw = next(m for m in makes if m["code"] == "VW")
    universal = next(m for m in makes if m["code"] == "UNIVERSAL")

    owner = create_user(
        email="kierowca1@example.pl",
        password="StrongPassword123",
        account_type=AccountType.PRIVATE,
        company_name=None,
    )
    other = create_user(
        email="kierowca2@example.pl",
        password="StrongPassword123",
        account_type=AccountType.PRIVATE,
        company_name=None,
    )
    h_owner = login_and_get_headers(client, owner.email, "StrongPassword123")
    h_other = login_and_get_headers(client, other.email, "StrongPassword123")

    # UNIVERSAL make must be rejected for personal garage
    bad_make = client.post(
        "/api/v1/users/me/vehicles",
        headers=h_owner,
        json={"vehicle_make_id": universal["id"], "model_name": "Auto", "year": 2015},
    )
    assert bad_make.status_code == 422
    assert bad_make.json()["error_code"] == "ERR_VEHICLE_MAKE_NOT_FOUND"

    # Invalid VIN (contains I or wrong length) must fail validation
    bad_vin = client.post(
        "/api/v1/users/me/vehicles",
        headers=h_owner,
        json={
            "vehicle_make_id": bmw["id"],
            "model_name": "Seria 3 E90",
            "year": 2009,
            "vin": "WBAVD13506AI12345",
        },
    )
    assert bad_vin.status_code == 422

    # First car automatically becomes primary; VIN normalized uppercase without spaces/dashes
    v1_resp = client.post(
        "/api/v1/users/me/vehicles",
        headers=h_owner,
        json={
            "vehicle_make_id": bmw["id"],
            "model_name": "Seria 3 E90",
            "year": 2009,
            "engine_spec": "2.0d N47D20",
            "fuel_type": FuelType.DIESEL.value,
            "vin": "wba-pp11020 e123456",
            "nickname": "Bimmer",
            "is_primary": False,
        },
    )
    assert v1_resp.status_code == 201, v1_resp.text
    v1 = v1_resp.json()
    assert v1["is_primary"] is True
    assert v1["vin"] == "WBAPP11020E123456"
    assert v1["nickname"] == "Bimmer"

    # Second car marked primary promotes itself and unsets v1
    v2_resp = client.post(
        "/api/v1/users/me/vehicles",
        headers=h_owner,
        json={
            "vehicle_make_id": vw["id"],
            "model_name": "Golf VII",
            "year": 2016,
            "engine_spec": "2.0 TSI",
            "fuel_type": FuelType.PETROL.value,
            "is_primary": True,
        },
    )
    assert v2_resp.status_code == 201, v2_resp.text
    v2 = v2_resp.json()
    assert v2["is_primary"] is True

    list_resp = client.get("/api/v1/users/me/vehicles", headers=h_owner)
    assert list_resp.status_code == 200
    listed = list_resp.json()
    assert [v["id"] for v in listed] == [v2["id"], v1["id"]]
    assert listed[1]["is_primary"] is False

    # Cross-user update/delete must return 404
    assert (
        client.put(
            f"/api/v1/users/me/vehicles/{v1['id']}",
            headers=h_other,
            json={"model_name": "Hacked"},
        ).status_code
        == 404
    )
    assert (
        client.delete(f"/api/v1/users/me/vehicles/{v1['id']}", headers=h_other).status_code == 404
    )

    # Public profile must expose vehicles WITHOUT vin or nickname
    pub = client.get(f"/api/v1/users/{owner.id}").json()
    assert len(pub["vehicles"]) == 2
    for pub_veh in pub["vehicles"]:
        assert "vin" not in pub_veh
        assert "nickname" not in pub_veh

    # Update v1 engine_spec & verify v2 remains primary
    upd = client.put(
        f"/api/v1/users/me/vehicles/{v1['id']}",
        headers=h_owner,
        json={"engine_spec": "2.0d N47 177KM", "vin": ""},
    )
    assert upd.status_code == 200
    assert upd.json()["engine_spec"] == "2.0d N47 177KM"
    assert upd.json()["vin"] is None

    # Deleting primary v2 promotes remaining v1 to primary
    del_resp = client.delete(f"/api/v1/users/me/vehicles/{v2['id']}", headers=h_owner)
    assert del_resp.status_code == 200
    after_del = client.get("/api/v1/users/me/vehicles", headers=h_owner).json()
    assert len(after_del) == 1
    assert after_del[0]["id"] == v1["id"]
    assert after_del[0]["is_primary"] is True

    # Adding 4 more reaches 5, 6th hits ERR_VEHICLE_LIMIT_EXCEEDED
    for idx in range(4):
        r = client.post(
            "/api/v1/users/me/vehicles",
            headers=h_owner,
            json={"vehicle_make_id": vw["id"], "model_name": f"Passat {idx}", "year": 2012 + idx},
        )
        assert r.status_code == 201
    sixth = client.post(
        "/api/v1/users/me/vehicles",
        headers=h_owner,
        json={"vehicle_make_id": vw["id"], "model_name": "Polo", "year": 2019},
    )
    assert sixth.status_code == 422
    assert sixth.json()["error_code"] == "ERR_VEHICLE_LIMIT_EXCEEDED"


def test_matching_uses_workshop_part_specializations_and_private_garage(client, create_user):
    makes = client.get("/api/v1/vehicle-makes").json()
    vw = next(m for m in makes if m["code"] == "VW")
    fiat = next(m for m in makes if m["code"] == "FIAT")

    seller = create_user(
        email="seller-parts@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="PartsSeller",
        nip="5250001003",
    )
    reman_shop = create_user(
        email="reman-turbo@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="TurboReman",
        nip="1234563218",
    )
    driver = create_user(
        email="driver-passat@example.pl",
        password="StrongPassword123",
        account_type=AccountType.PRIVATE,
        company_name=None,
    )

    h_seller = login_and_get_headers(client, seller.email, "StrongPassword123")
    h_reman = login_and_get_headers(client, reman_shop.email, "StrongPassword123")
    h_driver = login_and_get_headers(client, driver.email, "StrongPassword123")

    # Configure reman shop: REMANUFACTURING + TURBOCHARGER + VW
    client.put(
        "/api/v1/users/me/capabilities",
        headers=h_reman,
        json={
            "business_segments": [BusinessSegment.REMANUFACTURING.value],
            "part_specializations": [PartCategory.TURBOCHARGER.value],
            "vehicle_make_ids": [vw["id"]],
            "capabilities": [],
        },
    )

    # Configure driver garage: VW Passat B7 2012 2.0 TDI CFFB
    client.post(
        "/api/v1/users/me/vehicles",
        headers=h_driver,
        json={
            "vehicle_make_id": vw["id"],
            "model_name": "Passat B7",
            "year": 2012,
            "engine_spec": "2.0 TDI CFFB",
            "fuel_type": FuelType.DIESEL.value,
        },
    )

    turbo_vw = client.post(
        "/api/v1/listings",
        headers=h_seller,
        json={
            "listing_type": "PART_CORE",
            "part_category": "TURBOCHARGER",
            "condition": "CORE_COMPLETE",
            "title": "Turbina Passat B7 2.0 TDI CFFB do regeneracji",
            "estimated_value_grosze": 45000,
            "vehicle_make_id": vw["id"],
            "model_name": "Passat B7",
            "engine_spec": "2.0 TDI CFFB",
            "year_from": 2010,
            "year_to": 2015,
            "condition_checklist": {"housing_intact": True, "is_complete": True},
        },
    ).json()

    unrelated_fiat = client.post(
        "/api/v1/listings",
        headers=h_seller,
        json={
            "listing_type": "PART_WORKING",
            "part_category": "BODY_LIGHTING",
            "condition": "USED_WORKING",
            "title": "Lampa lewa Fiat Punto",
            "estimated_value_grosze": 25000,
            "vehicle_make_id": fiat["id"],
            "model_name": "Punto",
            "year_from": 2006,
            "year_to": 2011,
            "condition_checklist": {
                "tested_on_bench": False,
                "warranty_days": 14,
                "original_packaging": False,
                "minor_cosmetic_wear": True,
            },
        },
    ).json()

    reman_feed = client.get(
        "/api/v1/listings",
        headers=h_reman,
        params={"exclude_mine": "true", "sort": "MATCH"},
    ).json()["items"]
    assert [item["id"] for item in reman_feed] == [turbo_vw["id"], unrelated_fiat["id"]]
    assert reman_feed[0]["match_score"] > reman_feed[1]["match_score"]
    assert (
        "Część do regeneracji w Twojej specjalizacji" in reman_feed[0]["score_breakdown"]["reasons"]
    )

    driver_feed = client.get(
        "/api/v1/listings",
        headers=h_driver,
        params={"exclude_mine": "true", "sort": "MATCH"},
    ).json()["items"]
    assert [item["id"] for item in driver_feed] == [turbo_vw["id"], unrelated_fiat["id"]]
    assert driver_feed[0]["match_score"] > driver_feed[1]["match_score"]
    assert any(
        "Pasuje do Twojego auta: Volkswagen Passat B7 (2012)" in reason
        for reason in driver_feed[0]["score_breakdown"]["reasons"]
    )


def test_seed_populates_workshop_segments_parts_and_driver_garage(db_session):
    seed_demo_data(db_session)
    seed_demo_data(db_session)

    assert db_session.query(UserBusinessSegment).count() == 3
    assert db_session.query(UserPartSpecialization).count() == 7
    vehicles = db_session.query(UserVehicle).all()
    assert len(vehicles) == 1
    assert vehicles[0].model_name == "Seria 3 E90"
    assert vehicles[0].is_primary is True


def test_minimal_listing_new_categories_and_type_invariants(client, create_user):
    biz = create_user(
        email="biz-form@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="Zawieszenia Pro",
        nip="1234563218",
    )
    priv = create_user(
        email="priv-form@example.pl",
        password="StrongPassword123",
        account_type=AccountType.PRIVATE,
        company_name=None,
    )
    h_biz = login_and_get_headers(client, biz.email, "StrongPassword123")
    h_priv = login_and_get_headers(client, priv.email, "StrongPassword123")

    # New categories accepted in workshop part specializations
    cap_resp = client.put(
        "/api/v1/users/me/capabilities",
        headers=h_biz,
        json={
            "business_segments": [BusinessSegment.MECHANICAL_SERVICE.value],
            "part_specializations": [
                PartCategory.SUSPENSION.value,
                PartCategory.WHEELS_TIRES.value,
                PartCategory.INTERIOR.value,
            ],
            "vehicle_make_ids": [],
            "capabilities": [],
        },
    )
    assert cap_resp.status_code == 200, cap_resp.text
    assert set(cap_resp.json()["part_specializations"]) == {
        "SUSPENSION",
        "WHEELS_TIRES",
        "INTERIOR",
    }

    # Minimal listing without estimated_value_grosze and with empty checklist works
    minimal = client.post(
        "/api/v1/listings",
        headers=h_priv,
        json={
            "listing_type": "PART_WORKING",
            "part_category": "WHEELS_TIRES",
            "condition": "USED_WORKING",
            "title": "Komplet felg aluminiowych 17 cali BMW",
        },
    )
    assert minimal.status_code == 201, minimal.text
    assert minimal.json()["estimated_value_grosze"] == 0
    assert minimal.json()["part_category"] == "WHEELS_TIRES"

    # Category/type mismatches fail 422
    bad_part = client.post(
        "/api/v1/listings",
        headers=h_priv,
        json={
            "listing_type": "PART_CORE",
            "part_category": "WORKSHOP_SERVICE",
            "condition": "CORE_COMPLETE",
            "title": "Niepoprawna kategoria dla części",
        },
    )
    assert bad_part.status_code == 422

    bad_service = client.post(
        "/api/v1/listings",
        headers=h_biz,
        json={
            "listing_type": "SERVICE",
            "part_category": "TURBOCHARGER",
            "condition": "NOT_APPLICABLE",
            "title": "Niepoprawna kategoria dla usługi",
        },
    )
    assert bad_service.status_code == 422

    # PRIVATE user can also create SERVICE listing
    priv_service = client.post(
        "/api/v1/listings",
        headers=h_priv,
        json={
            "listing_type": "SERVICE",
            "part_category": "WORKSHOP_SERVICE",
            "condition": "NOT_APPLICABLE",
            "title": "Diagnostyka komputerowa i kasowanie błędów BMW",
            "condition_checklist": {
                "service_type": "COMPUTER_DIAGNOSTICS",
                "provides_invoice": False,
                "mobile_service": True,
                "estimated_lead_time_days": 1,
                "warranty_months": None,
            },
        },
    )
    assert priv_service.status_code == 201, priv_service.text
    assert priv_service.json()["part_category"] == "WORKSHOP_SERVICE"
    assert priv_service.json()["condition_checklist"]["service_type"] == "COMPUTER_DIAGNOSTICS"

    # BUSINESS user can create SERVICE listing even when omitting part_category
    biz_service = client.post(
        "/api/v1/listings",
        headers=h_biz,
        json={
            "listing_type": "SERVICE",
            "condition": "NOT_APPLICABLE",
            "title": "Geometria 3D i ustawienie zbieżności",
        },
    )
    assert biz_service.status_code == 201, biz_service.text
    assert biz_service.json()["part_category"] == "WORKSHOP_SERVICE"

    # Part condition_notes and updating PART_WORKING <-> PART_CORE works; part <-> service rejected
    minimal_id = minimal.json()["id"]
    patched_core = client.put(
        f"/api/v1/listings/{minimal_id}",
        headers=h_priv,
        json={
            "listing_type": "PART_CORE",
            "condition": "CORE_COMPLETE",
            "condition_checklist": {
                "housing_intact": True,
                "is_complete": True,
                "condition_notes": "Pęknięte łożysko, obudowa cała.",
            },
        },
    )
    assert patched_core.status_code == 200, patched_core.text
    assert patched_core.json()["listing_type"] == "PART_CORE"
    assert (
        patched_core.json()["condition_checklist"]["condition_notes"]
        == "Pęknięte łożysko, obudowa cała."
    )

    cross_kind = client.put(
        f"/api/v1/listings/{minimal_id}",
        headers=h_priv,
        json={"listing_type": "SERVICE", "condition": "NOT_APPLICABLE"},
    )
    assert cross_kind.status_code == 422
