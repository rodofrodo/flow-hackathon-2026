from sqlalchemy.orm import Session

from app.core.enums import (
    AccountType,
    CashPayer,
    MessageType,
    ProposalStatus,
    SettlementMode,
    TrustTier,
    VerificationStatus,
)
from app.core.errors import ERR_NOT_FOUND, not_found
from app.modules.identity.models import Capability, User
from app.modules.listings.models import Listing
from app.modules.transactions.models import Proposal, ProposalMessage
from app.modules.transactions.schemas import (
    ProposalListingSummary,
    ProposalMessageResponse,
    ProposalPartySummary,
    ProposalResponse,
)


def to_listing_summary(lst: Listing) -> ProposalListingSummary:
    return ProposalListingSummary(
        id=lst.id,
        title=lst.title,
        listing_type=lst.listing_type,
        part_category=lst.part_category,
        settlement_mode=SettlementMode(lst.settlement_mode),
        estimated_value_grosze=lst.estimated_value_grosze,
        oem_normalized=lst.oem_normalized,
        city=lst.city,
    )


def to_party_summary(user: User) -> ProposalPartySummary:
    return ProposalPartySummary(
        id=user.id,
        account_type=AccountType(user.account_type),
        display_name=user.display_name,
        company_name=user.company_name,
        avatar_media_id=user.avatar_media_id,
        verification_status=VerificationStatus(user.verification_status),
        trust_score=user.trust_score,
        trust_tier=TrustTier(user.trust_tier),
    )


def message_to_response(msg: ProposalMessage) -> ProposalMessageResponse:
    return ProposalMessageResponse(
        id=msg.id,
        proposal_id=msg.proposal_id,
        sender_id=msg.sender_id,
        message_type=MessageType(msg.message_type),
        body=msg.body,
        metadata=msg.metadata_json or {},
        created_at=msg.created_at,
    )


def get_proposal_with_listing(db: Session, proposal_id: int) -> tuple[Proposal, Listing]:
    row = (
        db.query(Proposal, Listing)
        .join(Listing, Listing.id == Proposal.listing_id)
        .filter(Proposal.id == proposal_id)
        .first()
    )
    if row is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono propozycji wymiany.")
    return row


def hydrate_proposals(
    db: Session,
    proposals: list[Proposal],
    viewer_id: int | None = None,
) -> list[ProposalResponse]:
    if not proposals:
        return []

    from app.modules.reputation.service import get_reviewed_proposal_ids

    proposal_ids = [p.id for p in proposals]
    reviewed_ids = (
        get_reviewed_proposal_ids(db, viewer_id, proposal_ids)
        if viewer_id is not None
        else set()
    )
    listing_ids = list(
        {p.listing_id for p in proposals}
        | {p.offered_listing_id for p in proposals if p.offered_listing_id is not None}
    )
    listings = {
        lst.id: lst for lst in db.query(Listing).filter(Listing.id.in_(listing_ids)).all()
    }
    user_ids = list(
        {p.proposer_id for p in proposals}
        | {listings[p.listing_id].author_id for p in proposals if p.listing_id in listings}
    )
    users = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()}

    cap_ids = list(
        {p.offered_capability_id for p in proposals if p.offered_capability_id is not None}
    )
    caps = (
        {c.id: c.code for c in db.query(Capability).filter(Capability.id.in_(cap_ids)).all()}
        if cap_ids
        else {}
    )

    msg_rows = (
        db.query(ProposalMessage)
        .filter(ProposalMessage.proposal_id.in_(proposal_ids))
        .order_by(ProposalMessage.created_at.asc(), ProposalMessage.id.asc())
        .all()
    )
    msgs_map: dict[int, list[ProposalMessageResponse]] = {pid: [] for pid in proposal_ids}
    for msg in msg_rows:
        msgs_map[msg.proposal_id].append(message_to_response(msg))

    results: list[ProposalResponse] = []
    for p in proposals:
        target_listing = listings[p.listing_id]
        proposer = users[p.proposer_id]
        author = users[target_listing.author_id]
        offered_listing = listings.get(p.offered_listing_id) if p.offered_listing_id else None
        results.append(
            ProposalResponse(
                id=p.id,
                listing_id=p.listing_id,
                listing=to_listing_summary(target_listing),
                proposer_id=p.proposer_id,
                proposer=to_party_summary(proposer),
                listing_author=to_party_summary(author),
                offered_listing_id=p.offered_listing_id,
                offered_listing=to_listing_summary(offered_listing) if offered_listing else None,
                offered_capability_id=p.offered_capability_id,
                offered_capability_code=caps.get(p.offered_capability_id)
                if p.offered_capability_id
                else None,
                offered_summary=p.offered_summary,
                settlement_mode=SettlementMode(p.settlement_mode),
                cash_adjustment_grosze=p.cash_adjustment_grosze,
                cash_payer=CashPayer(p.cash_payer),
                computed_match_score=p.computed_match_score,
                score_breakdown_snapshot=p.score_breakdown_snapshot or {},
                status=ProposalStatus(p.status),
                accepted_at=p.accepted_at,
                disputed_at=p.disputed_at,
                fault_user_id=p.fault_user_id,
                proposer_confirmed_at=p.proposer_confirmed_at,
                author_confirmed_at=p.author_confirmed_at,
                completed_at=p.completed_at,
                my_review_submitted=p.id in reviewed_ids,
                messages=msgs_map.get(p.id, []),
                created_at=p.created_at,
                updated_at=p.updated_at,
            )
        )
    return results
