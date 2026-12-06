import math
from collections import defaultdict
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core.enums import ProposalStatus, TrustEventType, TrustTier, VerificationStatus
from app.core.errors import ERR_NOT_FOUND, not_found
from app.core.time import to_utc, utcnow
from app.modules.identity.models import User
from app.modules.identity.service import apply_trust_snapshot
from app.modules.listings.models import Listing
from app.modules.reputation.models import Review, TrustEvent
from app.modules.reputation.schemas import (
    MyTrustSummaryResponse,
    TrustBreakdownResponse,
    TrustEventResponse,
)
from app.modules.transactions.models import Proposal


def half_up(value: float) -> int:
    return int(value + 0.5)


def same_non_empty_nip(user_a: User | None, user_b: User | None) -> bool:
    if user_a is None or user_b is None:
        return False
    return bool(user_a.nip and user_b.nip and user_a.nip == user_b.nip)


def _verification_points(verification_status: str) -> int:
    if verification_status == VerificationStatus.BUSINESS_VERIFIED.value:
        return 20
    if verification_status == VerificationStatus.CONTACT_VERIFIED.value:
        return 8
    return 0


def _compute_rating_and_reliability(
    db: Session, user: User
) -> tuple[int, int, float | None, int, int, int]:
    """Return (r_pts, n_u, avg_rating, signal_total, signal_positive)."""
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
        if same_non_empty_nip(user, reviewer):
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
    r_pts = half_up(45.0 * max(0.0, r_bayes - 1.0) / 4.0)
    reliability_pts = 2 if signal_total == 0 else half_up(5.0 * (signal_positive / signal_total))
    return r_pts, n_u, avg_rating, reliability_pts


def _compute_experience_points(
    db: Session, user: User, user_proposals: list[tuple[Proposal, int]]
) -> tuple[int, int]:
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
            if not same_non_empty_nip(user, cp_users.get(cp_id))
        }
    else:
        unique_counterparties = set()

    u_count = len(unique_counterparties)
    e_pts = min(25, half_up(25.0 * math.log1p(u_count) / math.log1p(20)))
    return e_pts, u_count


def _compute_activity_points(user: User, reliability_pts: int, ref_now: datetime) -> int:
    last_active = to_utc(user.last_active_at) or ref_now
    inactive_days = max(0.0, (ref_now - last_active).total_seconds() / 86400.0)
    if inactive_days <= 60:
        freshness_pts = 5
    elif inactive_days <= 120:
        freshness_pts = 2
    else:
        freshness_pts = 0
    return min(10, reliability_pts + freshness_pts)


def _compute_penalties(
    user_id: int, user_proposals: list[tuple[Proposal, int]], ref_now: datetime
) -> tuple[int, int, int]:
    """Return (penalty_points, open_disputes, fault_disputes_90d)."""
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

        updated_at = to_utc(prop.updated_at) or ref_now
        if prop.fault_user_id != user_id:
            continue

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
    return p_pts, open_disputes, fault_disputes_90d


def _resolve_trust_tier(
    *,
    score: int,
    verif: str,
    u_count: int,
    avg_rating: float | None,
    open_disputes: int,
    fault_disputes_90d: int,
) -> TrustTier:
    if score < 30 or fault_disputes_90d >= 2:
        return TrustTier.RESTRICTED
    if (
        verif == VerificationStatus.BUSINESS_VERIFIED.value
        and score >= 82
        and u_count >= 8
        and avg_rating is not None
        and avg_rating >= 4.5
        and open_disputes == 0
    ):
        return TrustTier.VERIFIED_PARTNER
    if (
        verif
        in (VerificationStatus.CONTACT_VERIFIED.value, VerificationStatus.BUSINESS_VERIFIED.value)
        and score >= 70
        and u_count >= 3
        and avg_rating is not None
        and avg_rating >= 4.2
    ):
        return TrustTier.TRUSTED
    if score >= 45 and (u_count >= 1 or verif != VerificationStatus.UNVERIFIED.value):
        return TrustTier.STANDARD
    return TrustTier.NEW


def calculate_user_trust_components(
    db: Session,
    user: User,
    now: datetime | None = None,
) -> tuple[int, TrustTier, TrustBreakdownResponse]:
    """Deterministic trust_score (0..100) and trust_tier calculator per ARCHITECTURE.md."""
    ref_now = now or utcnow()
    verif = user.verification_status
    v_pts = _verification_points(verif)
    r_pts, n_u, avg_rating, reliability_pts = _compute_rating_and_reliability(db, user)

    user_proposals = (
        db.query(Proposal, Listing.author_id)
        .join(Listing, Listing.id == Proposal.listing_id)
        .filter((Proposal.proposer_id == user.id) | (Listing.author_id == user.id))
        .all()
    )
    e_pts, u_count = _compute_experience_points(db, user, user_proposals)
    a_pts = _compute_activity_points(user, reliability_pts, ref_now)
    p_pts, open_disputes, fault_disputes_90d = _compute_penalties(
        user.id, user_proposals, ref_now
    )

    score = max(0, min(100, v_pts + r_pts + e_pts + a_pts - p_pts))
    tier = _resolve_trust_tier(
        score=score,
        verif=verif,
        u_count=u_count,
        avg_rating=avg_rating,
        open_disputes=open_disputes,
        fault_disputes_90d=fault_disputes_90d,
    )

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

    now = utcnow()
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
