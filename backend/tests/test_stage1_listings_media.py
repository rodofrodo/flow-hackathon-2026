import io
from datetime import UTC, datetime, timedelta
from pathlib import Path

from PIL import Image
from sqlalchemy.orm import undefer

from app.core.enums import AccountType, VerificationStatus
from app.modules.media.models import MediaAsset
from tests.conftest import login_and_get_headers


def _make_png_bytes(width: int = 80, height: int = 60, color=(20, 120, 220)) -> bytes:
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_capabilities_brands_and_public_profile(client, create_user):
    makes_resp = client.get("/api/v1/vehicle-makes")
    assert makes_resp.status_code == 200
    makes = makes_resp.json()
    assert len(makes) == 20
    vw = next(m for m in makes if m["code"] == "VW")

    caps_resp = client.get("/api/v1/capabilities")
    assert caps_resp.status_code == 200
    caps = caps_resp.json()
    assert len(caps) >= 14
    regen_turbo = next(c for c in caps if c["code"] == "REGEN_TURBO")

    user = create_user(
        email="warsztat1@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        nip="1234563218",
        verification_status=VerificationStatus.BUSINESS_VERIFIED,
    )
    headers = login_and_get_headers(client, "warsztat1@autocore.pl", "StrongPassword123")

    put_resp = client.put(
        "/api/v1/users/me/capabilities",
        headers=headers,
        json={
            "capabilities": [{"capability_id": regen_turbo["id"], "proficiency_level": 5}],
            "vehicle_make_ids": [vw["id"]],
        },
    )
    assert put_resp.status_code == 200, put_resp.text
    assert len(put_resp.json()["capabilities"]) == 1
    assert put_resp.json()["brand_specializations"][0]["code"] == "VW"

    public_resp = client.get(f"/api/v1/users/{user.id}")
    assert public_resp.status_code == 200
    pub = public_resp.json()
    assert "email" not in pub
    assert pub["company_name"] == "TurboSerwis Gliwice"
    assert pub["nip"] == "1234563218"
    assert pub["capabilities"][0]["code"] == "REGEN_TURBO"

    # Changing NIP on BUSINESS_VERIFIED user resets verification_status
    upd_resp = client.put(
        "/api/v1/users/me",
        headers=headers,
        json={"nip": "5250001003"},
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["nip"] == "5250001003"
    assert upd_resp.json()["verification_status"] == "UNVERIFIED"


def test_media_upload_magic_bytes_webp_and_limit(client, db_session, test_settings, create_user):
    create_user(email="media@autocore.pl", password="StrongPassword123")
    headers = login_and_get_headers(client, "media@autocore.pl", "StrongPassword123")

    # Spoofed extension / content-type must fail magic-bytes validation
    bad_resp = client.post(
        "/api/v1/media/upload",
        headers=headers,
        files={"file": ("fake.jpg", b"not-a-real-image-payload", "image/jpeg")},
    )
    assert bad_resp.status_code == 422
    assert bad_resp.json()["error_code"] == "ERR_MEDIA_INVALID_TYPE"

    # Valid PNG gets converted to WebP and served
    png_bytes = _make_png_bytes(120, 90)
    ok_resp = client.post(
        "/api/v1/media/upload",
        headers=headers,
        files={"file": ("turbo.png", png_bytes, "image/png")},
    )
    assert ok_resp.status_code == 201, ok_resp.text
    asset = ok_resp.json()
    assert asset["mime_type"] == "image/webp"
    assert asset["width"] == 120
    assert asset["height"] == 90

    fetch_resp = client.get(asset["url"])
    assert fetch_resp.status_code == 200
    assert fetch_resp.headers["content-type"] == "image/webp"
    assert fetch_resp.content[:4] == b"RIFF"
    assert fetch_resp.content[8:12] == b"WEBP"

    # Stored directly in database (media_assets.content), not as files on disk
    db_asset = (
        db_session.query(MediaAsset)
        .options(undefer(MediaAsset.content))
        .filter(MediaAsset.id == asset["id"])
        .first()
    )
    assert db_asset is not None
    assert db_asset.content == fetch_resp.content
    assert list(Path(test_settings.media_storage_dir).rglob("*")) == []

    del_resp = client.delete(f"/api/v1/media/{asset['id']}", headers=headers)
    assert del_resp.status_code == 200
    assert client.get(asset["url"]).status_code == 404


def test_listings_crud_validation_checklist_and_media_attachment(client, create_user):
    create_user(email="seller@autocore.pl", password="StrongPassword123")
    headers = login_and_get_headers(client, "seller@autocore.pl", "StrongPassword123")
    makes = client.get("/api/v1/vehicle-makes").json()
    vw = next(m for m in makes if m["code"] == "VW")

    # Upload 2 photos first
    media_ids = []
    for _ in range(2):
        up = client.post(
            "/api/v1/media/upload",
            headers=headers,
            files={"file": ("part.png", _make_png_bytes(), "image/png")},
        )
        assert up.status_code == 201
        media_ids.append(up.json()["id"])

    # Invalid checklist for PART_CORE (missing required fields) must fail 422
    bad_checklist = client.post(
        "/api/v1/listings",
        headers=headers,
        json={
            "listing_type": "PART_CORE",
            "part_category": "TURBOCHARGER",
            "condition": "CORE_COMPLETE",
            "title": "Turbo 2.0 TDI do regeneracji",
            "estimated_value_grosze": 45000,
            "condition_checklist": {"tested_on_bench": True},
        },
    )
    assert bad_checklist.status_code == 422
    assert bad_checklist.json()["error_code"] == "ERR_VALIDATION_FAILED"

    # URGENT without available_until fails 422
    bad_urgent = client.post(
        "/api/v1/listings",
        headers=headers,
        json={
            "listing_type": "PART_CORE",
            "part_category": "TURBOCHARGER",
            "condition": "CORE_COMPLETE",
            "title": "Turbo 2.0 TDI do regeneracji pilnie",
            "estimated_value_grosze": 45000,
            "urgency_mode": "URGENT",
            "condition_checklist": {"housing_intact": True, "is_complete": True},
        },
    )
    assert bad_urgent.status_code == 422

    # Valid PART_CORE listing with OEM, refs, wants, checklist, and media
    future_until = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    create_resp = client.post(
        "/api/v1/listings",
        headers=headers,
        json={
            "listing_type": "PART_CORE",
            "part_category": "TURBOCHARGER",
            "condition": "CORE_COMPLETE",
            "title": "Turbosprężarka 2.0 TDI CFFB do regeneracji",
            "description": "Kompletna część z demontażu",
            "settlement_mode": "BARTER_WITH_CASH",
            "estimated_value_grosze": 45000,
            "max_cash_adjustment_grosze": 90000,
            "oem_number": "03L-253-010-G",
            "vehicle_make_id": vw["id"],
            "model_name": "Passat B7",
            "year_from": 2010,
            "year_to": 2015,
            "condition_checklist": {
                "housing_intact": True,
                "is_complete": True,
                "shaft_or_rotor_free": True,
                "removed_from_running_vehicle": True,
                "oil_or_water_contamination": False,
            },
            "urgency_mode": "URGENT",
            "available_until": future_until,
            "oem_refs": [{"oem_number": "03L 253 016 F", "ref_type": "OEM_ALT"}],
            "wants": [{"want_type": "PART_CATEGORY", "part_category": "TURBOCHARGER"}],
            "media_ids": media_ids,
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    created = create_resp.json()
    assert created["oem_normalized"] == "03L253010G"
    assert created["oem_refs"][0]["oem_normalized"] == "03L253016F"
    assert len(created["media"]) == 2

    mine_resp = client.get("/api/v1/listings/mine", headers=headers)
    assert mine_resp.status_code == 200
    assert len(mine_resp.json()) == 1

    upd_resp = client.put(
        f"/api/v1/listings/{created['id']}",
        headers=headers,
        json={"estimated_value_grosze": 48000, "media_ids": [media_ids[0]]},
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["estimated_value_grosze"] == 48000
    assert len(upd_resp.json()["media"]) == 1

    del_resp = client.delete(f"/api/v1/listings/{created['id']}", headers=headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["status"] == "archived"
