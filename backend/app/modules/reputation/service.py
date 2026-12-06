import math
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.core.enums import (
    AccountType,
    ProposalStatus,
    TrustEventType,
    TrustTier,
    VerificationStatus,
)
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
from app.modules.identity.models import User
from app.modules.identity.service import apply_trust_snapshot, get_active_user_or_404
from app.modules.listings.models import Listing
from app.modules.reputation.models import Review, TrustEvent
from app.modules.reputation.schemas import (
    MyTrustSummaryResponse,
    ReviewCreateRequest,
    ReviewerSummary,
    ReviewResponse,
    TrustBreakdownResponse,
    TrustEventResponse,
)
from app.modules.transactions.models import Proposal


def _half_up(value: float) -> int:
    return int(value + 0.5)


def _to_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _same_non_empty_nip(user_a: User | None, user_b: User | None) -> bool:
    if user_a is None or user_b is None:
        return False
    return bool(user_a.nip and user_b.nip and user_a.nip == user_b.nip)


def calculate_user_trust_components(
    db: Session,
    user: User,
    now: datetime | None = None,
) -> tuple[int, TrustTier, TrustBreakdownResponse]:
    """Deterministic trust_score (0..100) and trust_tier calculator per ARCHITECTURE.md."""
    ref_now = now or datetime.now(UTC)

    # 1. Verification component V (0..20)
    verif = user.verification_status
    if verif == VerificationStatus.BUSINESS_VERIFIED.value:
        v_pts = 20
    elif verif == VerificationStatus.CONTACT_VERIFIED.value:
        v_pts = 8
    else:
        v_pts = 0

    # 2. Bayesian rating R (0..45), grouped per unique reviewer, excluding same NIP
    raw_reviews = (
        db.query(Review, User)
        .join(User, User.id == Review.reviewer_id)
        .filter(Review.reviewee_id == user.id)
        .all()
    )
    reviewer_ratings: dict[int, list[int]] = defaultdict(list)
    signal_total = 0
    signal_positive = 0
    for rev, reviewer in raw_reviews:
        if _same_non_empty_nip(user, reviewer):
            continue
        reviewer_ratings[rev.reviewer_id].append(rev.rating)
        if rev.condition_as_described is not None:
            signal_total += 1
            if rev.condition_as_described:
                signal_positive += 1
        if rev.timeliness_ok is not None:
            signal_total += 1
            if rev.timeliness_ok:
                signal_positive += 1

    per_reviewer_avgs = [sum(vals) / len(vals) for vals in reviewer_ratings.values()]
    n_u = len(per_reviewer_avgs)
    avg_rating = round(sum(per_reviewer_avgs) / n_u, 4) if n_u > 0 else None

    m_weight = 3.0
    c_prior = 3.8
    r_bayes = (m_weight * c_prior + sum(per_reviewer_avgs)) / (m_weight + n_u)
    r_pts = _half_up(45.0 * max(0.0, r_bayes - 1.0) / 4.0)

    # 3. Experience E (0..25) across unique counterparties on bilaterally confirmed COMPLETED deals
    user_proposals = (
        db.query(Proposal, Listing.author_id)
        .join(Listing, Listing.id == Proposal.listing_id)
        .filter((Proposal.proposer_id == user.id) | (Listing.author_id == user.id))
        .all()
    )
    counterparty_ids: set[int] = set()
    for prop, author_id in user_proposals:
        if (
            prop.status == ProposalStatus.COMPLETED.value
            and prop.proposer_confirmed_at is not None
            and prop.author_confirmed_at is not None
        ):
            cp_id = author_id if prop.proposer_id == user.id else prop.proposer_id
            counterparty_ids.add(cp_id)

    if counterparty_ids:
        cp_users = {u.id: u for u in db.query(User).filter(User.id.in_(counterparty_ids)).all()}
        unique_counterparties = {
            cp_id
            for cp_id in counterparty_ids
            if not _same_non_empty_nip(user, cp_users.get(cp_id))
        }
    else:
        unique_counterparties = set()

    u_count = len(unique_counterparties)
    e_pts = min(25, _half_up(25.0 * math.log1p(u_count) / math.log1p(20)))

    # 4. Operational reliability & activity A (0..10)
    reliability_pts = 2 if signal_total == 0 else _half_up(5.0 * (signal_positive / signal_total))
    last_active = _to_utc(user.last_active_at) or ref_now
    inactive_days = max(0.0, (ref_now - last_active).total_seconds() / 86400.0)
    if inactive_days <= 60:
        freshness_pts = 5
    elif inactive_days <= 120:
        freshness_pts = 2
    else:
        freshness_pts = 0
    a_pts = min(10, reliability_pts + freshness_pts)

    # 5. Penalties P
    cutoff_180 = ref_now - timedelta(days=180)
    cutoff_90 = ref_now - timedelta(days=90)
    open_disputes = 0
    fault_disputes_180d = 0
    fault_disputes_90d = 0
    total_accepted_deals = 0
    post_accept_fault_cancels_all = 0
    post_accept_fault_cancels_180d = 0

    for prop, _author_id in user_proposals:
        if prop.status == ProposalStatus.DISPUTED.value:
            open_disputes += 1
        if prop.accepted_at is not None:
            total_accepted_deals += 1

        updated_at = _to_utc(prop.updated_at) or ref_now
        if prop.fault_user_id == user.id:
            if prop.disputed_at is not None:
                if updated_at >= cutoff_180:
                    fault_disputes_180d += 1
                if updated_at >= cutoff_90:
                    fault_disputes_90d += 1
            elif prop.accepted_at is not None and prop.status in (
                ProposalStatus.WITHDRAWN.value,
                ProposalStatus.CANCELLED.value,
            ):
                post_accept_fault_cancels_all += 1
                if updated_at >= cutoff_180:
                    post_accept_fault_cancels_180d += 1

    cancel_rate = (
        post_accept_fault_cancels_all / total_accepted_deals if total_accepted_deals > 0 else 0.0
    )
    cancel_penalty = 8 * post_accept_fault_cancels_180d if cancel_rate > 0.10 else 0
    p_pts = 18 * fault_disputes_180d + cancel_penalty

    score = max(0, min(100, v_pts + r_pts + e_pts + a_pts - p_pts))

    # Gate thresholds checked top-down
    if score < 30 or fault_disputes_90d >= 2:
        tier = TrustTier.RESTRICTED
    elif (
        verif == VerificationStatus.BUSINESS_VERIFIED.value
        and score >= 82
        and u_count >= 8
        and avg_rating is not None
        and avg_rating >= 4.5
        and open_disputes == 0
    ):
        tier = TrustTier.VERIFIED_PARTNER
    elif (
        verif
        in (VerificationStatus.CONTACT_VERIFIED.value, VerificationStatus.BUSINESS_VERIFIED.value)
        and score >= 70
        and u_count >= 3
        and avg_rating is not None
        and avg_rating >= 4.2
    ):
        tier = TrustTier.TRUSTED
    elif score >= 45 and (u_count >= 1 or verif != VerificationStatus.UNVERIFIED.value):
        tier = TrustTier.STANDARD
    else:
        tier = TrustTier.NEW

    breakdown = TrustBreakdownResponse(
        verification_points=v_pts,
        rating_points=r_pts,
        experience_points=e_pts,
        activity_reliability_points=a_pts,
        penalty_points=p_pts,
        unique_counterparties=u_count,
        unique_reviewers=n_u,
        average_rating=round(avg_rating, 2) if avg_rating is not None else None,
        open_disputes=open_disputes,
    )
    return score, tier, breakdown


def recompute_user_trust(
    db: Session,
    user_id: int,
    event_type: str = TrustEventType.RECOMPUTED.value,
    ref_id: int | None = None,
    commit: bool = True,
) -> tuple[int, TrustTier, TrustBreakdownResponse]:
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono użytkownika.")

    now = datetime.now(UTC)
    score, tier, breakdown = calculate_user_trust_components(db, user, now=now)
    apply_trust_snapshot(db, user.id, score, tier)
    db.add(
        TrustEvent(
            user_id=user.id,
            event_type=event_type,
            ref_id=ref_id,
            score_after=score,
            tier_after=tier.value,
            details=breakdown.model_dump(),
            created_at=now,
        )
    )
    if commit:
        db.commit()
    return score, tier, breakdown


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

    if _same_non_empty_nip(reviewer, reviewee):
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

    now = datetime.now(UTC)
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
    db.refresh(review)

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


def list_user_reviews(db: Session, user_id: int) -> list[ReviewResponse]:
    get_active_user_or_404(db, user_id)
    rows = (
        db.query(Review, User)
        .join(User, User.id == Review.reviewer_id)
        .filter(Review.reviewee_id == user_id)
        .order_by(Review.created_at.desc(), Review.id.desc())
        .all()
    )
    return [
        ReviewResponse(
            id=rev.id,
            proposal_id=rev.proposal_id,
            reviewer_id=rev.reviewer_id,
            reviewee_id=rev.reviewee_id,
            reviewer=ReviewerSummary(
                id=reviewer.id,
                account_type=AccountType(reviewer.account_type),
                display_name=reviewer.display_name,
                company_name=reviewer.company_name,
            ),
            rating=rev.rating,
            condition_as_described=rev.condition_as_described,
            timeliness_ok=rev.timeliness_ok,
            comment=rev.comment or "",
            created_at=rev.created_at,
        )
        for rev, reviewer in rows
    ]


def get_my_trust_summary(db: Session, current_user: User) -> MyTrustSummaryResponse:
    score, tier, breakdown = calculate_user_trust_components(db, current_user)
    events = (
        db.query(TrustEvent)
        .filter(TrustEvent.user_id == current_user.id)
        .order_by(TrustEvent.created_at.desc(), TrustEvent.id.desc())
        .limit(20)
        .all()
    )
    return MyTrustSummaryResponse(
        user_id=current_user.id,
        verification_status=VerificationStatus(current_user.verification_status),
        trust_score=score,
        trust_tier=tier,
        breakdown=breakdown,
        recent_events=[
            TrustEventResponse(
                id=ev.id,
                event_type=ev.event_type,
                ref_id=ev.ref_id,
                score_after=ev.score_after,
                tier_after=TrustTier(ev.tier_after),
                details=ev.details or {},
                created_at=ev.created_at,
            )
            for ev in events
        ],
    )
