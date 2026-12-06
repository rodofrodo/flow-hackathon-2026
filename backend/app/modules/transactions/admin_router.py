from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import UserRole
from app.core.security import require_roles
from app.modules.identity.models import User
from app.modules.transactions import service
from app.modules.transactions.schemas import AdminDisputeResolveRequest, ProposalResponse

router = APIRouter(prefix="/api/v1/admin", tags=["admin-transactions"])


@router.post("/proposals/{proposal_id}/resolve-dispute", response_model=ProposalResponse)
def resolve_dispute(
    proposal_id: int,
    data: AdminDisputeResolveRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    return service.resolve_dispute_admin(db, proposal_id, admin_user, data)
