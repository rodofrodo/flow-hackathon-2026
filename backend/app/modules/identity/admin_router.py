from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import UserRole
from app.core.security import require_roles
from app.modules.identity import service
from app.modules.identity.models import User
from app.modules.identity.schemas import AdminVerificationUpdateRequest, UserResponse

router = APIRouter(prefix="/api/v1/admin", tags=["admin-identity"])


@router.get("/users", response_model=list[UserResponse])
def list_users(
    _admin: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    return service.list_users_admin(db)


@router.patch("/users/{user_id}/verification", response_model=UserResponse)
def update_user_verification(
    user_id: int,
    data: AdminVerificationUpdateRequest,
    _admin: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    return service.update_user_verification_admin(db, user_id, data)
