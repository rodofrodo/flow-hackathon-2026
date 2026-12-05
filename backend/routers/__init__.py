from routers.admin import router as admin_router
from routers.auth import router as auth_router
from routers.catalog import router as catalog_router
from routers.health import router as health_router
from routers.listings import router as listings_router
from routers.matches import router as matches_router

ALL_ROUTERS = [
    health_router,
    auth_router,
    catalog_router,
    listings_router,
    matches_router,
    admin_router,
]

__all__ = [
    "ALL_ROUTERS",
    "admin_router",
    "auth_router",
    "catalog_router",
    "health_router",
    "listings_router",
    "matches_router",
]
