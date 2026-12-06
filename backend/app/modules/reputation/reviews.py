from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.enums import AccountType, ProposalStatus, TrustEventType
from app.core.errors import (
    ERR_FORBIDDEN,
    ERR_NOT_FOUND,
    ERR_REVIEW_ALREADY_EXISTS,
    ERR_REVIEW_NOT_ALLOWED,
    ERR_REVIEW_SAME_NIP,
    conflict,
    forbidden,
    not_found,
    unprocessable,
)
from app.core.time import utcnow
from app.modules.identity.models import User
from app.modules.identity.service import get_active_user_or_404
from app.modules.listings.models import Listing
from app.modules.reputation.models import Review
from app.modules.reputation.schemas import ReviewCreateRequest, ReviewerSummary, ReviewResponse
from app.modules.reputation.trust import recompute_user_trust, same_non_empty_nip
from app.modules.transactions.models import Proposal


def _review_to_response(review: Review, reviewer: User) -> ReviewResponse:
    return ReviewResponse(
        id=review.id,
        proposal_id=review.proposal_id,
        reviewer_id=review.reviewer_id,
        reviewee_id=review.reviewee_id,
        reviewer=ReviewerSummary(
            id=reviewer.id,
            account_type=AccountType(reviewer.account_type),
            display_name=reviewer.display_name,
            company_name=reviewer.company_name,
        ),
        rating=review.rating,
        condition_as_described=review.condition_as_described,
        timeliness_ok=review.timeliness_ok,
        comment=review.comment or "",
        created_at=review.created_at,
    )


def create_review_for_proposal(
    db: Session,
    proposal_id: int,
    reviewer: User,
    data: ReviewCreateRequest,
) -> ReviewResponse:
    row = (
        db.query(Proposal, Listing)
        .join(Listing, Listing.id == Proposal.listing_id)
        .filter(Proposal.id == proposal_id)
        .first()
    )
    if row is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono propozycji wymiany.")
    proposal, listing = row

    if reviewer.id not in (proposal.proposer_id, listing.author_id):
        raise forbidden(ERR_FORBIDDEN, "Tylko uczestnicy transakcji mogą wystawić ocenę.")

    if (
        proposal.status != ProposalStatus.COMPLETED.value
        or proposal.proposer_confirmed_at is None
        or proposal.author_confirmed_at is None
    ):
        raise unprocessable(
            ERR_REVIEW_NOT_ALLOWED,
            "Ocenę można wystawić wyłącznie po obustronnym potwierdzeniu "
            "zakończenia transakcji (COMPLETED).",
            {"proposal_id": "Transakcja nie jest obustronnie zakończona."},
        )

    reviewee_id = listing.author_id if reviewer.id == proposal.proposer_id else proposal.proposer_id
    reviewee = get_active_user_or_404(db, reviewee_id)

    if same_non_empty_nip(reviewer, reviewee):
        raise forbidden(
            ERR_REVIEW_SAME_NIP,
            "Konta powiązane tym samym numerem NIP nie mogą wystawiać sobie ocen.",
        )

    existing = (
        db.query(Review)
        .filter(Review.proposal_id == proposal_id, Review.reviewer_id == reviewer.id)
        .first()
    )
    if existing is not None:
        raise conflict(
            ERR_REVIEW_ALREADY_EXISTS,
            "Wystawiłeś już ocenę dla tej transakcji.",
            {"proposal_id": "Ocena została już wystawiona."},
        )

    now = utcnow()
    review = Review(
        proposal_id=proposal_id,
        reviewer_id=reviewer.id,
        reviewee_id=reviewee.id,
        rating=data.rating,
        condition_as_described=data.condition_as_described,
        timeliness_ok=data.timeliness_ok,
        comment=data.comment.strip(),
        created_at=now,
    )
    try:
        db.add(review)
        db.flush()
        recompute_user_trust(
            db,
            reviewee.id,
            event_type=TrustEventType.REVIEW_RECEIVED.value,
            ref_id=review.id,
            commit=False,
        )
        reviewer.last_active_at = now
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise conflict(
            ERR_REVIEW_ALREADY_EXISTS,
            "Wystawiłeś już ocenę dla tej transakcji.",
            {"proposal_id": "Ocena została już wystawiona."},
        ) from exc

    db.refresh(review)
    return _review_to_response(review, reviewer)


def list_user_reviews(db: Session, user_id: int) -> list[ReviewResponse]:
    get_active_user_or_404(db, user_id)
    rows = (
        db.query(Review, User)
        .join(User, User.id == Review.reviewer_id)
        .filter(Review.reviewee_id == user_id)
        .order_by(Review.created_at.desc(), Review.id.desc())
        .all()
    )
    return [_review_to_response(rev, reviewer) for rev, reviewer in rows]


def get_reviewed_proposal_ids(
    db: Session, reviewer_id: int, proposal_ids: list[int]
) -> set[int]:
    """Return subset of proposal_ids already reviewed by reviewer_id."""
    if not proposal_ids:
        return set()
    rows = (
        db.query(Review.proposal_id)
        .filter(Review.reviewer_id == reviewer_id, Review.proposal_id.in_(proposal_ids))
        .all()
    )
    return {row[0] for row in rows}
