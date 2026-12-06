from fastapi import APIRouter, status

from app.core.deps import CurrentUser, DbSession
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
    current_user: CurrentUser,
    db: DbSession,
):
    return service.create_review_for_proposal(db, proposal_id, current_user, data)


@router.get("/users/{user_id}/reviews", response_model=list[ReviewResponse])
def get_user_reviews(user_id: int, db: DbSession):
    return service.list_user_reviews(db, user_id)


@router.get("/users/me/trust", response_model=MyTrustSummaryResponse)
def get_my_trust(current_user: CurrentUser, db: DbSession):
    return service.get_my_trust_summary(db, current_user)
