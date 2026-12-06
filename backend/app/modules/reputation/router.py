from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.identity.models import User
from app.modules.reputation import service
from app.modules.reputation.schemas import (
    MyTrustSummaryResponse,
    ReviewCreateRequest,
    ReviewResponse,
)

router = APIRouter(prefix="/api/v1", tags=["reputation"])


@router.post(
    "/proposals/{proposal_id}/reviews",
    response_model=ReviewResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_review(
    proposal_id: int,
    data: ReviewCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.create_review_for_proposal(db, proposal_id, current_user, data)


@router.get("/users/{user_id}/reviews", response_model=list[ReviewResponse])
def get_user_reviews(user_id: int, db: Session = Depends(get_db)):
    return service.list_user_reviews(db, user_id)


@router.get("/users/me/trust", response_model=MyTrustSummaryResponse)
def get_my_trust(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.get_my_trust_summary(db, current_user)
