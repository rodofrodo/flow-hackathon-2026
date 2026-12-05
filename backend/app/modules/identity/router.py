from fastapi import APIRouter, Depends, Header, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.database import get_db
from app.core.security import get_app_settings, get_current_user
from app.modules.identity import service
from app.modules.identity.models import User
from app.modules.identity.schemas import (
    AuthTokenResponse,
    LoginRequest,
    RegisterRequest,
    UserResponse,
    UserUpdateRequest,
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
    user_agent: str | None = Header(default=None, alias="User-Agent"),
    cfg: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
):
    return service.register_user(db, data, response, cfg, user_agent=user_agent)


@router.post("/auth/login", response_model=AuthTokenResponse)
def login(
    data: LoginRequest,
    response: Response,
    user_agent: str | None = Header(default=None, alias="User-Agent"),
    cfg: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
):
    return service.login_user(db, data, response, cfg, user_agent=user_agent)


@router.post("/auth/refresh", response_model=AuthTokenResponse)
def refresh(
    request: Request,
    response: Response,
    user_agent: str | None = Header(default=None, alias="User-Agent"),
    cfg: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
):
    raw_refresh = request.cookies.get(cfg.refresh_cookie_name)
    return service.refresh_session(db, raw_refresh, response, cfg, user_agent=user_agent)


@router.post("/auth/logout")
def logout(
    request: Request,
    response: Response,
    cfg: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
):
    raw_refresh = request.cookies.get(cfg.refresh_cookie_name)
    return service.logout_session(db, raw_refresh, response, cfg)


@router.get("/users/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return service.user_to_response(current_user)


@router.put("/users/me", response_model=UserResponse)
def update_me(
    data: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.update_profile(db, current_user, data)
