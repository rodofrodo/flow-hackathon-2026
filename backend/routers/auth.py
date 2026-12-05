from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from core.security import clear_auth_cookie, get_current_user
from db import models
from db.database import get_db
from schemas.auth import (
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    UserResponse,
    UserUpdateRequest,
)
from services import auth_service

router = APIRouter(prefix="/api/v1", tags=["auth"])


@router.post(
    "/auth/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    data: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    return auth_service.register_user(db, data, response)


@router.post("/auth/login", response_model=AuthResponse)
def login(
    data: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    return auth_service.login_user(db, data, response)


@router.post("/auth/logout")
def logout(response: Response):
    clear_auth_cookie(response)
    return {"status": "ok"}


@router.get("/users/me", response_model=UserResponse)
def get_me(current_user: models.User = Depends(get_current_user)):
    return auth_service.user_to_response(current_user)


@router.put("/users/me", response_model=UserResponse)
def update_me(
    data: UserUpdateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return auth_service.update_profile(db, current_user, data)
