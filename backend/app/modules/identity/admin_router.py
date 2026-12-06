from fastapi import APIRouter

from app.core.deps import AdminUser, DbSession
from app.modules.identity import service
from app.modules.identity.schemas import AdminVerificationUpdateRequest, UserResponse

router = APIRouter(prefix="/api/v1/admin", tags=["admin-identity"])


@router.get("/users", response_model=list[UserResponse])
def list_users(_admin: AdminUser, db: DbSession):
    return service.list_users_admin(db)


@router.patch("/users/{user_id}/verification", response_model=UserResponse)
def update_user_verification(
    user_id: int,
    data: AdminVerificationUpdateRequest,
    _admin: AdminUser,
    db: DbSession,
):
    return service.update_user_verification_admin(db, user_id, data)
