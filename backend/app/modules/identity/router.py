from fastapi import APIRouter, Header, Query, Request, Response, status

from app.core.deps import AppSettings, CurrentUser, DbSession
from app.core.enums import CapabilityCategory
from app.modules.identity import service
from app.modules.identity.schemas import (
    AuthTokenResponse,
    CapabilityResponse,
    LoginRequest,
    PublicUserProfileResponse,
    RegisterRequest,
    UserCapabilitiesResponse,
    UserCapabilitiesUpdateRequest,
    UserResponse,
    UserUpdateRequest,
    UserVehicleCreateRequest,
    UserVehicleResponse,
    UserVehicleUpdateRequest,
)

router = APIRouter(prefix="/api/v1", tags=["identity"])


@router.post(
    "/auth/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    data: RegisterRequest,
    response: Response,
    cfg: AppSettings,
    db: DbSession,
    user_agent: str | None = Header(default=None, alias="User-Agent"),
):
    return service.register_user(db, data, response, cfg, user_agent=user_agent)


@router.post("/auth/login", response_model=AuthTokenResponse)
def login(
    data: LoginRequest,
    response: Response,
    cfg: AppSettings,
    db: DbSession,
    user_agent: str | None = Header(default=None, alias="User-Agent"),
):
    return service.login_user(db, data, response, cfg, user_agent=user_agent)


@router.post("/auth/refresh", response_model=AuthTokenResponse)
def refresh(
    request: Request,
    response: Response,
    cfg: AppSettings,
    db: DbSession,
    user_agent: str | None = Header(default=None, alias="User-Agent"),
):
    raw_refresh = request.cookies.get(cfg.refresh_cookie_name)
    return service.refresh_session(db, raw_refresh, response, cfg, user_agent=user_agent)


@router.post("/auth/logout")
def logout(
    request: Request,
    response: Response,
    cfg: AppSettings,
    db: DbSession,
):
    raw_refresh = request.cookies.get(cfg.refresh_cookie_name)
    return service.logout_session(db, raw_refresh, response, cfg)


@router.get("/users/me", response_model=UserResponse)
def get_me(current_user: CurrentUser):
    return service.user_to_response(current_user)


@router.put("/users/me", response_model=UserResponse)
def update_me(
    data: UserUpdateRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    return service.update_profile(db, current_user, data)


@router.get("/capabilities", response_model=list[CapabilityResponse])
def list_capabilities(
    db: DbSession,
    category: CapabilityCategory | None = Query(default=None),
):
    return service.list_capabilities(db, category=category)


@router.get("/users/me/capabilities", response_model=UserCapabilitiesResponse)
def get_my_capabilities(
    current_user: CurrentUser,
    db: DbSession,
):
    return service.get_user_capabilities_and_brands(db, current_user.id)


@router.put("/users/me/capabilities", response_model=UserCapabilitiesResponse)
def update_my_capabilities(
    data: UserCapabilitiesUpdateRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    return service.replace_user_capabilities_and_brands(db, current_user, data)


@router.get("/users/me/vehicles", response_model=list[UserVehicleResponse])
def get_my_vehicles(
    current_user: CurrentUser,
    db: DbSession,
):
    return service.list_user_vehicles(db, current_user.id)


@router.post(
    "/users/me/vehicles",
    response_model=UserVehicleResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_my_vehicle(
    data: UserVehicleCreateRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    return service.create_user_vehicle(db, current_user, data)


@router.put("/users/me/vehicles/{vehicle_id}", response_model=UserVehicleResponse)
def update_my_vehicle(
    vehicle_id: int,
    data: UserVehicleUpdateRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    return service.update_user_vehicle(db, current_user, vehicle_id, data)


@router.delete("/users/me/vehicles/{vehicle_id}")
def delete_my_vehicle(
    vehicle_id: int,
    current_user: CurrentUser,
    db: DbSession,
):
    return service.delete_user_vehicle(db, current_user, vehicle_id)


@router.get("/users/{user_id}", response_model=PublicUserProfileResponse)
def get_public_user(user_id: int, db: DbSession):
    return service.get_public_user_profile(db, user_id)
