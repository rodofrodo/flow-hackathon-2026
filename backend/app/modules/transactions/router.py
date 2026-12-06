from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.identity.models import User
from app.modules.transactions import service
from app.modules.transactions.schemas import (
    ProposalCreateRequest,
    ProposalMessageCreateRequest,
    ProposalMessageResponse,
    ProposalRespondRequest,
    ProposalResponse,
    ProposalUpdateRequest,
)

router = APIRouter(prefix="/api/v1", tags=["transactions"])


@router.post(
    "/listings/{listing_id}/proposals",
    response_model=ProposalResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_proposal(
    listing_id: int,
    data: ProposalCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.create_proposal(db, listing_id, current_user, data)


@router.get("/proposals/sent", response_model=list[ProposalResponse])
def get_sent_proposals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.list_sent_proposals(db, current_user)


@router.get("/proposals/incoming", response_model=list[ProposalResponse])
def get_incoming_proposals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.list_incoming_proposals(db, current_user)


@router.get("/proposals/{proposal_id}", response_model=ProposalResponse)
def get_proposal(
    proposal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.get_proposal_detail(db, proposal_id, current_user)


@router.patch("/proposals/{proposal_id}", response_model=ProposalResponse)
def update_proposal(
    proposal_id: int,
    data: ProposalUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.update_proposal(db, proposal_id, current_user, data)


@router.post(
    "/proposals/{proposal_id}/messages",
    response_model=ProposalMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_message(
    proposal_id: int,
    data: ProposalMessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.post_proposal_message(db, proposal_id, current_user, data)


@router.post("/proposals/{proposal_id}/respond", response_model=ProposalResponse)
def respond_proposal(
    proposal_id: int,
    data: ProposalRespondRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.respond_to_proposal(db, proposal_id, current_user, data)


@router.post("/proposals/{proposal_id}/confirm-completion", response_model=ProposalResponse)
def confirm_completion(
    proposal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.confirm_proposal_completion(db, proposal_id, current_user)
