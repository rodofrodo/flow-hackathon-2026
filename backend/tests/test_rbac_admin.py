from app.core.enums import UserRole
from tests.conftest import login_and_get_headers


def test_admin_endpoints_enforce_rbac(client, create_user):
    regular_user = create_user(
        email="user@warsztat.pl",
        password="UserPassword123",
        role=UserRole.USER,
    )
    create_user(
        email="admin@autocore.pl",
        password="AdminPassword123",
        role=UserRole.ADMIN,
        display_name="Administrator",
        company_name=None,
    )

    unauth = client.get("/api/v1/admin/users")
    assert unauth.status_code == 401
    assert unauth.json()["error_code"] == "ERR_AUTH_REQUIRED"

    user_headers = login_and_get_headers(client, "user@warsztat.pl", "UserPassword123")
    forbidden_resp = client.get("/api/v1/admin/users", headers=user_headers)
    assert forbidden_resp.status_code == 403
    assert forbidden_resp.json()["error_code"] == "ERR_FORBIDDEN"

    admin_headers = login_and_get_headers(client, "admin@autocore.pl", "AdminPassword123")
    list_resp = client.get("/api/v1/admin/users", headers=admin_headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 2

    verify_resp = client.patch(
        f"/api/v1/admin/users/{regular_user.id}/verification",
        headers=admin_headers,
        json={"verification_status": "BUSINESS_VERIFIED"},
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["verification_status"] == "BUSINESS_VERIFIED"
    assert verify_resp.json()["verified_at"] is not None
