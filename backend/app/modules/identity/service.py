"""Public facade for the identity module."""

from app.modules.identity.auth_service import (
    login_user,
    logout_session,
    refresh_session,
    register_user,
)
from app.modules.identity.capabilities_service import (
    ensure_active_capabilities_exist,
    get_user_capabilities_and_brands,
    list_capabilities,
    replace_user_capabilities_and_brands,
)
from app.modules.identity.profile_service import (
    apply_trust_snapshot,
    get_active_user_or_404,
    get_public_user_profile,
    list_users_admin,
    update_profile,
    update_user_verification_admin,
    user_to_response,
)
from app.modules.identity.vehicles_service import (
    create_user_vehicle,
    delete_user_vehicle,
    list_public_user_vehicles,
    list_user_vehicles,
    update_user_vehicle,
)

__all__ = [
    "apply_trust_snapshot",
    "create_user_vehicle",
    "delete_user_vehicle",
    "ensure_active_capabilities_exist",
    "get_active_user_or_404",
    "get_public_user_profile",
    "get_user_capabilities_and_brands",
    "list_capabilities",
    "list_public_user_vehicles",
    "list_user_vehicles",
    "list_users_admin",
    "login_user",
    "logout_session",
    "refresh_session",
    "register_user",
    "replace_user_capabilities_and_brands",
    "update_profile",
    "update_user_vehicle",
    "update_user_verification_admin",
    "user_to_response",
]
