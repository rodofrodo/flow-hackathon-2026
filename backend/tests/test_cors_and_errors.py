def test_cors_explicit_origins(client):
    allowed = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert allowed.headers.get("access-control-allow-credentials") == "true"

    disallowed = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://evil-domain.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert disallowed.headers.get("access-control-allow-origin") is None


def test_legacy_endpoints_removed(client):
    assert client.get("/api/test-all").status_code == 404
    assert client.get("/api/v1/catalog-items").status_code == 404
    assert (
        client.post(
            "/api/v1/admin/boosts",
            json={"item_id": 1, "sponsor_name": "Test", "multiplier": 1.5},
        ).status_code
        == 404
    )


def test_error_responses_format(client):
    validation_resp = client.post(
        "/api/v1/auth/register",
        json={"email": "niepoprawny-email", "password": "123", "display_name": "A"},
    )
    assert validation_resp.status_code == 422
    val_body = validation_resp.json()
    assert val_body["error_code"] == "ERR_VALIDATION_FAILED"
    assert isinstance(val_body["detail"], str)
    assert isinstance(val_body["fields"], dict)

    not_found_resp = client.get("/api/v1/nieistniejacy-zasob")
    assert not_found_resp.status_code == 404
    nf_body = not_found_resp.json()
    assert nf_body["error_code"] == "ERR_NOT_FOUND"
    assert nf_body["error_code"].startswith("ERR_")
