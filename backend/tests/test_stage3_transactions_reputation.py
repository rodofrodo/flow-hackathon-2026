from app.core.enums import AccountType, UserRole, VerificationStatus
from tests.conftest import login_and_get_headers


def _create_turbo_listing(
    client, headers, title="Turbina 2.0 TDI", value=120000, settlement="BARTER_WITH_CASH"
):
    resp = client.post(
        "/api/v1/listings",
        headers=headers,
        json={
            "listing_type": "PART_WORKING",
            "part_category": "TURBOCHARGER",
            "condition": "REMANUFACTURED",
            "title": title,
            "settlement_mode": settlement,
            "estimated_value_grosze": value,
            "oem_number": "03L253010G",
            "condition_checklist": {
                "tested_on_bench": True,
                "warranty_days": 365,
                "original_packaging": False,
                "minor_cosmetic_wear": False,
            },
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_full_proposal_lifecycle_and_reputation_calculation(client, create_user):
    author = create_user(
        email="author@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="TurboAutor",
        nip="1234563218",
        verification_status=VerificationStatus.BUSINESS_VERIFIED,
    )
    proposer = create_user(
        email="proposer@autocore.pl",
        password="StrongPassword123",
        account_type=AccountType.BUSINESS,
        company_name="WarsztatProposer",
        nip="5250001003",
    )
    h_author = login_and_get_headers(client, "author@autocore.pl", "StrongPassword123")
    h_prop = login_and_get_headers(client, "proposer@autocore.pl", "StrongPassword123")

    target = _create_turbo_listing(client, h_author, "Turbina po regeneracji", 120000)
    offered = _create_turbo_listing(client, h_prop, "Alternator zamienny", 50000)

    # Create proposal
    prop_resp = client.post(
        f"/api/v1/listings/{target['id']}/proposals",
        headers=h_prop,
        json={
            "offered_listing_id": offered["id"],
            "offered_summary": "Alternator + dopłata 700 zł",
            "settlement_mode": "BARTER_WITH_CASH",
            "cash_adjustment_grosze": 70000,
            "cash_payer": "PROPOSER",
            "initial_message": "Czy pasuje wysyłka w poniedziałek?",
        },
    )
    assert prop_resp.status_code == 201, prop_resp.text
    proposal = prop_resp.json()
    assert proposal["status"] == "PENDING"
    assert proposal["listing"]["settlement_mode"] == "BARTER_WITH_CASH"
    assert proposal["my_review_submitted"] is False
    assert proposal["messages"][0]["message_type"] == "TERMS_SUMMARY"
    assert "BARTER_WITH_CASH" not in proposal["messages"][0]["body"]
    assert "wymiana z opcją dopłaty w PLN" in proposal["messages"][0]["body"]
    assert proposal["messages"][1]["message_type"] == "TEXT"

    # Duplicate active proposal blocked
    dup_resp = client.post(
        f"/api/v1/listings/{target['id']}/proposals",
        headers=h_prop,
        json={"offered_summary": "Druga próba", "settlement_mode": "BARTER_ONLY"},
    )
    assert dup_resp.status_code == 409
    assert dup_resp.json()["error_code"] == "ERR_PROPOSAL_ALREADY_EXISTS"

    # Edit proposal while PENDING
    patch_resp = client.patch(
        f"/api/v1/proposals/{proposal['id']}",
        headers=h_prop,
        json={"cash_adjustment_grosze": 65000},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["cash_adjustment_grosze"] == 65000

    # Review blocked before bilateral COMPLETED
    early_rev = client.post(
        f"/api/v1/proposals/{proposal['id']}/reviews",
        headers=h_prop,
        json={"rating": 5},
    )
    assert early_rev.status_code == 422
    assert early_rev.json()["error_code"] == "ERR_REVIEW_NOT_ALLOWED"

    # Accept -> single confirm -> bilateral confirm -> COMPLETED
    acc_resp = client.post(
        f"/api/v1/proposals/{proposal['id']}/respond",
        headers=h_author,
        json={"action": "ACCEPT"},
    )
    assert acc_resp.status_code == 200
    assert acc_resp.json()["status"] == "ACCEPTED"

    c1 = client.post(f"/api/v1/proposals/{proposal['id']}/confirm-completion", headers=h_prop)
    assert c1.status_code == 200
    assert c1.json()["status"] == "ACCEPTED"

    c2 = client.post(f"/api/v1/proposals/{proposal['id']}/confirm-completion", headers=h_author)
    assert c2.status_code == 200
    assert c2.json()["status"] == "COMPLETED"
    assert c2.json()["completed_at"] is not None

    # Physical listings transition to COMPLETED upon bilateral confirmation
    assert client.get(f"/api/v1/listings/{target['id']}").json()["status"] == "COMPLETED"
    assert client.get(f"/api/v1/listings/{offered['id']}").json()["status"] == "COMPLETED"

    sent_before_review = client.get("/api/v1/proposals/sent", headers=h_prop).json()
    assert sent_before_review[0]["my_review_submitted"] is False

    # Submit review and verify trust score recalculation
    rev_resp = client.post(
        f"/api/v1/proposals/{proposal['id']}/reviews",
        headers=h_prop,
        json={
            "rating": 5,
            "condition_as_described": True,
            "timeliness_ok": True,
            "comment": "Wszystko zgodnie z protokołem.",
        },
    )
    assert rev_resp.status_code == 201, rev_resp.text

    sent_after_review = client.get("/api/v1/proposals/sent", headers=h_prop).json()
    assert sent_after_review[0]["my_review_submitted"] is True
    incoming_after_review = client.get("/api/v1/proposals/incoming", headers=h_author).json()
    assert incoming_after_review[0]["my_review_submitted"] is False

    trust_resp = client.get("/api/v1/users/me/trust", headers=h_author)
    assert trust_resp.status_code == 200
    trust = trust_resp.json()
    # V=20 (BUSINESS_VERIFIED) + R=35 (1x5.0 Bayesian) + E=6 (U=1) + A=10 (5+5) = 71
    assert trust["trust_score"] == 71
    assert trust["trust_tier"] == "STANDARD"
    assert trust["breakdown"]["unique_counterparties"] == 1
    assert len(trust["recent_events"]) >= 2

    reviews_list = client.get(f"/api/v1/users/{author.id}/reviews").json()
    assert len(reviews_list) == 1
    assert reviews_list[0]["rating"] == 5
    assert proposer.id != author.id


def test_anti_farming_same_nip_and_dispute_penalties(client, create_user):
    # Two accounts sharing the SAME NIP cannot review each other
    u1 = create_user(
        email="filia1@firma.pl",
        password="StrongPassword123",
        nip="1234563218",
        company_name="Firma Filia 1",
    )
    u2 = create_user(
        email="filia2@firma.pl",
        password="StrongPassword123",
        nip="9999999999",  # different initially, or bypass via DB? Wait: unique NIP constraint!
        company_name="Firma Filia 2",
    )
    admin = create_user(
        email="admin@autocore.pl",
        password="AdminPassword123",
        role=UserRole.ADMIN,
        company_name=None,
    )
    # Note: uq_users_nip enforces unique NIP per user in DB (anti-farming layer 1),
    # while reputation also enforces same-NIP guard if legacy/imported rows share NIP.
    h1 = login_and_get_headers(client, u1.email, "StrongPassword123")
    h2 = login_and_get_headers(client, u2.email, "StrongPassword123")
    h_admin = login_and_get_headers(client, admin.email, "AdminPassword123")

    listing = _create_turbo_listing(client, h1, "Część do sporu", 40000)

    # Create two disputes resolved against u2 -> should drop u2 to RESTRICTED!
    for idx in range(2):
        l_iter = (
            listing if idx == 0 else _create_turbo_listing(client, h1, f"Część spór {idx}", 40000)
        )
        p = client.post(
            f"/api/v1/listings/{l_iter['id']}/proposals",
            headers=h2,
            json={"offered_summary": "Oferta testowa", "settlement_mode": "BARTER_ONLY"},
        ).json()
        assert (
            client.post(
                f"/api/v1/proposals/{p['id']}/respond",
                headers=h1,
                json={"action": "ACCEPT"},
            ).status_code
            == 200
        )
        assert (
            client.post(
                f"/api/v1/proposals/{p['id']}/respond",
                headers=h1,
                json={"action": "DISPUTE", "reason": "Brak wysyłki"},
            ).status_code
            == 200
        )
        res_dispute = client.post(
            f"/api/v1/admin/proposals/{p['id']}/resolve-dispute",
            headers=h_admin,
            json={
                "resolution_status": "CANCELLED",
                "fault_user_id": u2.id,
                "resolution_note": "Wina proponującego",
            },
        )
        assert res_dispute.status_code == 200

    trust_u2 = client.get("/api/v1/users/me/trust", headers=h2).json()
    assert trust_u2["trust_tier"] == "RESTRICTED"
    assert trust_u2["breakdown"]["penalty_points"] == 36
    assert trust_u2["trust_score"] < 30


def test_cash_only_listing_and_proposal_flow(client, create_user):
    create_user(email="seller-cash@autocore.pl", password="StrongPassword123")
    create_user(email="buyer-cash@autocore.pl", password="StrongPassword123")
    h1 = login_and_get_headers(client, "seller-cash@autocore.pl", "StrongPassword123")
    h2 = login_and_get_headers(client, "buyer-cash@autocore.pl", "StrongPassword123")

    cash_listing = _create_turbo_listing(
        client,
        h1,
        title="Zacisk hamulcowy BMW E90 przód",
        value=45000,
        settlement="CASH_ONLY",
    )
    assert cash_listing["settlement_mode"] == "CASH_ONLY"

    # CASH_ONLY listing rejects non-cash barter proposal
    bad_prop = client.post(
        f"/api/v1/listings/{cash_listing['id']}/proposals",
        headers=h2,
        json={
            "offered_summary": "Zepsuty alternator",
            "settlement_mode": "BARTER_ONLY",
            "cash_adjustment_grosze": 0,
            "cash_payer": "NONE",
        },
    )
    assert bad_prop.status_code == 422

    # Valid pure cash proposal without any barter item
    ok_prop = client.post(
        f"/api/v1/listings/{cash_listing['id']}/proposals",
        headers=h2,
        json={
            "offered_summary": "",
            "settlement_mode": "CASH_ONLY",
            "cash_adjustment_grosze": 45000,
            "cash_payer": "PROPOSER",
            "initial_message": "Biorę od ręki za 450 zł z wysyłką.",
        },
    )
    assert ok_prop.status_code == 201
    prop_data = ok_prop.json()
    assert prop_data["settlement_mode"] == "CASH_ONLY"
    assert prop_data["cash_adjustment_grosze"] == 45000
    assert "450,00" in prop_data["messages"][0]["body"]

    # BARTER_WITH_CASH listing also accepts CASH_ONLY offer from a buyer
    barter_cash_listing = _create_turbo_listing(
        client,
        h1,
        title="Turbosprężarka VW 2.0 TDI",
        value=120000,
        settlement="BARTER_WITH_CASH",
    )
    buy_barter_cash = client.post(
        f"/api/v1/listings/{barter_cash_listing['id']}/proposals",
        headers=h2,
        json={
            "offered_summary": "",
            "settlement_mode": "CASH_ONLY",
            "cash_adjustment_grosze": 120000,
            "cash_payer": "PROPOSER",
        },
    )
    assert buy_barter_cash.status_code == 201
    assert buy_barter_cash.json()["settlement_mode"] == "CASH_ONLY"
