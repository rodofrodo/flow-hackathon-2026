from fastapi import APIRouter

from app.core.deps import AdminUser, DbSession
from app.modules.transactions import service
from app.modules.transactions.schemas import AdminDisputeResolveRequest, ProposalResponse

router = APIRouter(prefix="/api/v1/admin", tags=["admin-transactions"])


@router.post("/proposals/{proposal_id}/resolve-dispute", response_model=ProposalResponse)
def resolve_dispute(
    proposal_id: int,
    data: AdminDisputeResolveRequest,
    admin_user: AdminUser,
    db: DbSession,
):
    return service.resolve_dispute_admin(db, proposal_id, admin_user, data)
