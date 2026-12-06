from datetime import datetime

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.enums import (
    CashPayer,
    ListingStatus,
    ListingType,
    MessageType,
    ProposalAction,
    ProposalStatus,
    SettlementMode,
    TrustEventType,
)
from app.core.errors import (
    ERR_FORBIDDEN,
    ERR_INVALID_TRANSITION,
    ERR_LISTING_NOT_ACTIVE,
    ERR_PROPOSAL_ALREADY_EXISTS,
    ERR_PROPOSAL_SELF_TARGET,
    conflict,
    forbidden,
    unprocessable,
)
from app.core.time import utcnow
from app.modules.identity.models import User
from app.modules.listings.models import Listing
from app.modules.listings.service import expire_urgent_listings, get_listing_or_404
from app.modules.matching.service import compute_match_for_user_and_listing
from app.modules.reputation.service import recompute_user_trust
from app.modules.transactions.hydration import get_proposal_with_listing, hydrate_proposals
from app.modules.transactions.models import Proposal, ProposalMessage
from app.modules.transactions.schemas import (
    AdminDisputeResolveRequest,
    ProposalCreateRequest,
    ProposalRespondRequest,
    ProposalResponse,
    ProposalUpdateRequest,
)
from app.modules.transactions.validation import (
    add_terms_summary_message,
    validate_offered_refs,
    validate_settlement_against_listing,
)


def create_proposal(
    db: Session,
    listing_id: int,
    proposer: User,
    data: ProposalCreateRequest,
) -> ProposalResponse:
    listing = get_listing_or_404(db, listing_id)
    if listing.status != ListingStatus.ACTIVE.value:
        raise unprocessable(
            ERR_LISTING_NOT_ACTIVE,
            "Propozycję można złożyć wyłącznie dla aktywnego ogłoszenia.",
            {"listing_id": "Ogłoszenie nie jest aktywne."},
        )
    if listing.author_id == proposer.id:
        raise unprocessable(
            ERR_PROPOSAL_SELF_TARGET,
            "Nie możesz złożyć propozycji wymiany do własnego ogłoszenia.",
        )

    existing = (
        db.query(Proposal)
        .filter(
            Proposal.listing_id == listing.id,
            Proposal.proposer_id == proposer.id,
            Proposal.status.in_([ProposalStatus.PENDING.value, ProposalStatus.ACCEPTED.value]),
        )
        .first()
    )
    if existing is not None:
        raise conflict(
            ERR_PROPOSAL_ALREADY_EXISTS,
            "Masz już aktywną propozycję wymiany dla tego ogłoszenia.",
            {"listing_id": "Aktywna propozycja już istnieje."},
        )

    validate_settlement_against_listing(
        listing,
        data.settlement_mode,
        data.cash_adjustment_grosze,
        data.cash_payer,
    )
    offered_listing, offered_capability = validate_offered_refs(
        db,
        proposer_id=proposer.id,
        target_listing_id=listing.id,
        offered_listing_id=data.offered_listing_id,
        offered_capability_id=data.offered_capability_id,
    )

    match_eval = compute_match_for_user_and_listing(
        db,
        user=proposer,
        target_listing=listing,
        reference_listing_id=data.offered_listing_id,
    )

    now = utcnow()
    proposal = Proposal(
        listing_id=listing.id,
        proposer_id=proposer.id,
        offered_listing_id=data.offered_listing_id,
        offered_capability_id=data.offered_capability_id,
        offered_summary=data.offered_summary,
        settlement_mode=data.settlement_mode.value,
        cash_adjustment_grosze=data.cash_adjustment_grosze,
        cash_payer=data.cash_payer.value,
        computed_match_score=match_eval.match_score,
        score_breakdown_snapshot=match_eval.score_breakdown.model_dump(),
        status=ProposalStatus.PENDING.value,
        created_at=now,
        updated_at=now,
    )
    try:
        db.add(proposal)
        db.flush()

        add_terms_summary_message(
            db,
            proposal_id=proposal.id,
            sender_id=proposer.id,
            target_listing=listing,
            offered_listing=offered_listing,
            offered_capability=offered_capability,
            offered_summary=data.offered_summary,
            settlement_mode=data.settlement_mode,
            cash_adjustment_grosze=data.cash_adjustment_grosze,
            cash_payer=data.cash_payer,
            match_score=match_eval.match_score,
            now=now,
        )
        if data.initial_message:
            db.add(
                ProposalMessage(
                    proposal_id=proposal.id,
                    sender_id=proposer.id,
                    message_type=MessageType.TEXT.value,
                    body=data.initial_message,
                    metadata_json={},
                    created_at=now,
                )
            )

        proposer.last_active_at = now
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise conflict(
            ERR_PROPOSAL_ALREADY_EXISTS,
            "Masz już aktywną propozycję wymiany dla tego ogłoszenia.",
            {"listing_id": "Aktywna propozycja już istnieje."},
        ) from exc

    db.refresh(proposal)
    return hydrate_proposals(db, [proposal], viewer_id=proposer.id)[0]


def list_sent_proposals(db: Session, current_user: User) -> list[ProposalResponse]:
    rows = (
        db.query(Proposal)
        .filter(Proposal.proposer_id == current_user.id)
        .order_by(Proposal.updated_at.desc(), Proposal.id.desc())
        .all()
    )
    return hydrate_proposals(db, rows, viewer_id=current_user.id)


def list_incoming_proposals(db: Session, current_user: User) -> list[ProposalResponse]:
    rows = (
        db.query(Proposal)
        .join(Listing, Listing.id == Proposal.listing_id)
        .filter(Listing.author_id == current_user.id)
        .order_by(Proposal.updated_at.desc(), Proposal.id.desc())
        .all()
    )
    return hydrate_proposals(db, rows, viewer_id=current_user.id)


def get_proposal_detail(db: Session, proposal_id: int, current_user: User) -> ProposalResponse:
    proposal, listing = get_proposal_with_listing(db, proposal_id)
    if current_user.id not in (proposal.proposer_id, listing.author_id):
        raise forbidden(ERR_FORBIDDEN, "Brak dostępu do tej propozycji wymiany.")
    return hydrate_proposals(db, [proposal], viewer_id=current_user.id)[0]


def update_proposal(
    db: Session,
    proposal_id: int,
    current_user: User,
    data: ProposalUpdateRequest,
) -> ProposalResponse:
    expire_urgent_listings(db)
    proposal, listing = get_proposal_with_listing(db, proposal_id)
    if proposal.proposer_id != current_user.id:
        raise forbidden(ERR_FORBIDDEN, "Tylko autor propozycji może modyfikować jej warunki.")
    if proposal.status != ProposalStatus.PENDING.value:
        raise unprocessable(
            ERR_INVALID_TRANSITION,
            "Warunki można modyfikować wyłącznie dla propozycji w statusie PENDING.",
        )
    if listing.status != ListingStatus.ACTIVE.value:
        raise unprocessable(
            ERR_LISTING_NOT_ACTIVE,
            "Docelowe ogłoszenie nie jest już aktywne.",
            {"listing_id": "Ogłoszenie nie jest aktywne."},
        )

    fields_set = data.model_fields_set
    next_offered_listing_id = (
        data.offered_listing_id
        if "offered_listing_id" in fields_set
        else proposal.offered_listing_id
    )
    next_offered_capability_id = (
        data.offered_capability_id
        if "offered_capability_id" in fields_set
        else proposal.offered_capability_id
    )
    next_offered_summary = (
        (data.offered_summary or "").strip()
        if "offered_summary" in fields_set
        else proposal.offered_summary
    )
    next_settlement = (
        data.settlement_mode
        if "settlement_mode" in fields_set and data.settlement_mode is not None
        else SettlementMode(proposal.settlement_mode)
    )
    next_cash = (
        data.cash_adjustment_grosze
        if "cash_adjustment_grosze" in fields_set and data.cash_adjustment_grosze is not None
        else proposal.cash_adjustment_grosze
    )
    next_payer = (
        data.cash_payer
        if "cash_payer" in fields_set and data.cash_payer is not None
        else CashPayer(proposal.cash_payer)
    )

    if (
        not (next_settlement == SettlementMode.CASH_ONLY and next_cash > 0)
        and next_offered_listing_id is None
        and next_offered_capability_id is None
        and not next_offered_summary
    ):
        raise unprocessable(
            detail="Propozycja musi zawierać oferowane ogłoszenie, specjalizację lub opis."
        )

    validate_settlement_against_listing(listing, next_settlement, next_cash, next_payer)
    offered_listing, offered_capability = validate_offered_refs(
        db,
        proposer_id=current_user.id,
        target_listing_id=listing.id,
        offered_listing_id=next_offered_listing_id,
        offered_capability_id=next_offered_capability_id,
    )

    match_eval = compute_match_for_user_and_listing(
        db,
        user=current_user,
        target_listing=listing,
        reference_listing_id=next_offered_listing_id,
    )

    now = utcnow()
    proposal.offered_listing_id = next_offered_listing_id
    proposal.offered_capability_id = next_offered_capability_id
    proposal.offered_summary = next_offered_summary
    proposal.settlement_mode = next_settlement.value
    proposal.cash_adjustment_grosze = next_cash
    proposal.cash_payer = next_payer.value
    proposal.computed_match_score = match_eval.match_score
    proposal.score_breakdown_snapshot = match_eval.score_breakdown.model_dump()
    proposal.updated_at = now

    add_terms_summary_message(
        db,
        proposal_id=proposal.id,
        sender_id=current_user.id,
        target_listing=listing,
        offered_listing=offered_listing,
        offered_capability=offered_capability,
        offered_summary=next_offered_summary,
        settlement_mode=next_settlement,
        cash_adjustment_grosze=next_cash,
        cash_payer=next_payer,
        match_score=match_eval.match_score,
        now=now,
        prefix="Zaktualizowano warunki. ",
    )
    current_user.last_active_at = now
    db.commit()
    db.refresh(proposal)
    return hydrate_proposals(db, [proposal], viewer_id=current_user.id)[0]


def _apply_proposal_transition(
    db: Session,
    *,
    proposal: Proposal,
    listing: Listing,
    actor: User,
    is_author: bool,
    is_proposer: bool,
    action: ProposalAction,
    now: datetime,
) -> tuple[str, list[tuple[int, str]]]:
    recompute_targets: list[tuple[int, str]] = []

    if action == ProposalAction.ACCEPT:
        if not is_author:
            raise forbidden(ERR_FORBIDDEN, "Tylko autor ogłoszenia może zaakceptować propozycję.")
        if proposal.status != ProposalStatus.PENDING.value:
            raise unprocessable(
                ERR_INVALID_TRANSITION, "Akceptować można tylko propozycję PENDING."
            )
        if listing.status != ListingStatus.ACTIVE.value:
            raise unprocessable(
                ERR_LISTING_NOT_ACTIVE,
                "Nie można zaakceptować propozycji dla nieaktywnego ogłoszenia.",
                {"listing_id": "Ogłoszenie nie jest już aktywne."},
            )
        if proposal.offered_listing_id is not None:
            offered = (
                db.query(Listing).filter(Listing.id == proposal.offered_listing_id).first()
            )
            if offered is None or offered.status != ListingStatus.ACTIVE.value:
                raise unprocessable(
                    ERR_LISTING_NOT_ACTIVE,
                    "Oferowane ogłoszenie nie jest już aktywne.",
                    {"offered_listing_id": "Oferowane ogłoszenie nie jest aktywne."},
                )
        proposal.status = ProposalStatus.ACCEPTED.value
        proposal.accepted_at = now
        return "Autor ogłoszenia zaakceptował warunki wymiany.", recompute_targets

    if action == ProposalAction.REJECT:
        if not is_author:
            raise forbidden(ERR_FORBIDDEN, "Tylko autor ogłoszenia może odrzucić propozycję.")
        if proposal.status != ProposalStatus.PENDING.value:
            raise unprocessable(
                ERR_INVALID_TRANSITION, "Odrzucić można tylko propozycję PENDING."
            )
        proposal.status = ProposalStatus.REJECTED.value
        return "Autor ogłoszenia odrzucił propozycję wymiany.", recompute_targets

    if action == ProposalAction.WITHDRAW:
        if not is_proposer:
            raise forbidden(ERR_FORBIDDEN, "Tylko składający propozycję może ją wycofać.")
        if proposal.status not in (ProposalStatus.PENDING.value, ProposalStatus.ACCEPTED.value):
            raise unprocessable(
                ERR_INVALID_TRANSITION, "Wycofać można tylko propozycję PENDING lub ACCEPTED."
            )
        was_accepted = proposal.status == ProposalStatus.ACCEPTED.value
        proposal.status = ProposalStatus.WITHDRAWN.value
        if was_accepted:
            proposal.fault_user_id = actor.id
            recompute_targets.append((actor.id, TrustEventType.LATE_WITHDRAWAL.value))
            return (
                "Składający wycofał propozycję po wcześniejszej akceptacji.",
                recompute_targets,
            )
        return "Składający wycofał propozycję.", recompute_targets

    if action == ProposalAction.CANCEL:
        if proposal.status != ProposalStatus.ACCEPTED.value:
            raise unprocessable(
                ERR_INVALID_TRANSITION,
                "Anulować można tylko zaakceptowaną propozycję (ACCEPTED).",
            )
        proposal.status = ProposalStatus.CANCELLED.value
        proposal.fault_user_id = actor.id
        recompute_targets.append((actor.id, TrustEventType.LATE_WITHDRAWAL.value))
        return "Zaakceptowana propozycja została anulowana przez jedną ze stron.", recompute_targets

    # ProposalAction.DISPUTE
    if proposal.status != ProposalStatus.ACCEPTED.value:
        raise unprocessable(
            ERR_INVALID_TRANSITION, "Spór można zgłosić wyłącznie dla transakcji ACCEPTED."
        )
    proposal.status = ProposalStatus.DISPUTED.value
    proposal.disputed_at = now
    recompute_targets.append((proposal.proposer_id, TrustEventType.RECOMPUTED.value))
    recompute_targets.append((listing.author_id, TrustEventType.RECOMPUTED.value))
    return "Zgłoszono spór dotyczący realizacji wymiany.", recompute_targets


def respond_to_proposal(
    db: Session,
    proposal_id: int,
    actor: User,
    data: ProposalRespondRequest,
) -> ProposalResponse:
    expire_urgent_listings(db)
    proposal, listing = get_proposal_with_listing(db, proposal_id)
    is_author = actor.id == listing.author_id
    is_proposer = actor.id == proposal.proposer_id
    if not (is_author or is_proposer):
        raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do tej propozycji.")

    now = utcnow()
    event_text, recompute_targets = _apply_proposal_transition(
        db,
        proposal=proposal,
        listing=listing,
        actor=actor,
        is_author=is_author,
        is_proposer=is_proposer,
        action=data.action,
        now=now,
    )

    if data.reason.strip():
        event_text = f"{event_text} Powód: {data.reason.strip()}"

    proposal.updated_at = now
    actor.last_active_at = now
    db.add(
        ProposalMessage(
            proposal_id=proposal.id,
            sender_id=actor.id,
            message_type=MessageType.SYSTEM_EVENT.value,
            body=event_text,
            metadata_json={"action": data.action.value, "status_after": proposal.status},
            created_at=now,
        )
    )
    db.flush()

    for target_uid, evt in recompute_targets:
        recompute_user_trust(db, target_uid, event_type=evt, ref_id=proposal.id, commit=False)

    db.commit()
    db.refresh(proposal)
    return hydrate_proposals(db, [proposal], viewer_id=actor.id)[0]


def _mark_physical_listings_completed(
    db: Session,
    listing: Listing,
    offered_listing_id: int | None,
    now: datetime,
) -> None:
    """Transition physical part/core listings to COMPLETED; SERVICE listings stay ACTIVE."""
    if (
        listing.listing_type != ListingType.SERVICE.value
        and listing.status == ListingStatus.ACTIVE.value
    ):
        listing.status = ListingStatus.COMPLETED.value
        listing.updated_at = now

    if offered_listing_id is not None:
        offered = db.query(Listing).filter(Listing.id == offered_listing_id).first()
        if (
            offered is not None
            and offered.listing_type != ListingType.SERVICE.value
            and offered.status == ListingStatus.ACTIVE.value
        ):
            offered.status = ListingStatus.COMPLETED.value
            offered.updated_at = now


def confirm_proposal_completion(
    db: Session,
    proposal_id: int,
    actor: User,
) -> ProposalResponse:
    proposal, listing = get_proposal_with_listing(db, proposal_id)
    is_author = actor.id == listing.author_id
    is_proposer = actor.id == proposal.proposer_id
    if not (is_author or is_proposer):
        raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do potwierdzenia tej transakcji.")
    if proposal.status != ProposalStatus.ACCEPTED.value:
        raise unprocessable(
            ERR_INVALID_TRANSITION,
            "Potwierdzić realizację można wyłącznie dla propozycji ACCEPTED.",
        )

    already_confirmed = (is_proposer and proposal.proposer_confirmed_at is not None) or (
        is_author and proposal.author_confirmed_at is not None
    )
    if already_confirmed:
        return hydrate_proposals(db, [proposal], viewer_id=actor.id)[0]

    now = utcnow()
    if is_proposer:
        proposal.proposer_confirmed_at = now
    if is_author:
        proposal.author_confirmed_at = now

    both_confirmed = (
        proposal.proposer_confirmed_at is not None and proposal.author_confirmed_at is not None
    )
    if both_confirmed:
        proposal.status = ProposalStatus.COMPLETED.value
        proposal.completed_at = now
        _mark_physical_listings_completed(db, listing, proposal.offered_listing_id, now)
        event_body = (
            "Obie strony potwierdziły realizację wymiany. Transakcja zakończona (COMPLETED)."
        )
    else:
        who = "Składający propozycję" if is_proposer else "Autor ogłoszenia"
        event_body = f"{who} potwierdził realizację wymiany. Oczekiwanie na drugą stronę."

    proposal.updated_at = now
    actor.last_active_at = now
    db.add(
        ProposalMessage(
            proposal_id=proposal.id,
            sender_id=actor.id,
            message_type=MessageType.SYSTEM_EVENT.value,
            body=event_body,
            metadata_json={"completed": both_confirmed},
            created_at=now,
        )
    )
    db.flush()

    if both_confirmed:
        recompute_user_trust(
            db,
            proposal.proposer_id,
            event_type=TrustEventType.PROPOSAL_COMPLETED.value,
            ref_id=proposal.id,
            commit=False,
        )
        recompute_user_trust(
            db,
            listing.author_id,
            event_type=TrustEventType.PROPOSAL_COMPLETED.value,
            ref_id=proposal.id,
            commit=False,
        )

    db.commit()
    db.refresh(proposal)
    return hydrate_proposals(db, [proposal], viewer_id=actor.id)[0]


def resolve_dispute_admin(
    db: Session,
    proposal_id: int,
    admin_user: User,
    data: AdminDisputeResolveRequest,
) -> ProposalResponse:
    proposal, listing = get_proposal_with_listing(db, proposal_id)
    if proposal.status != ProposalStatus.DISPUTED.value:
        raise unprocessable(
            ERR_INVALID_TRANSITION,
            "Rozstrzygnąć można wyłącznie propozycję w statusie DISPUTED.",
        )

    if data.fault_user_id is not None and data.fault_user_id not in (
        proposal.proposer_id,
        listing.author_id,
    ):
        raise unprocessable(
            detail="fault_user_id musi wskazywać jednego z uczestników sporu.",
            fields={"fault_user_id": "Niepoprawny uczestnik sporu."},
        )

    now = utcnow()
    proposal.status = data.resolution_status
    proposal.fault_user_id = data.fault_user_id
    if data.resolution_status == ProposalStatus.COMPLETED.value:
        proposal.proposer_confirmed_at = proposal.proposer_confirmed_at or now
        proposal.author_confirmed_at = proposal.author_confirmed_at or now
        proposal.completed_at = now
        _mark_physical_listings_completed(db, listing, proposal.offered_listing_id, now)
    proposal.updated_at = now

    note = data.resolution_note.strip() or "Spór rozstrzygnięty przez administratora."
    db.add(
        ProposalMessage(
            proposal_id=proposal.id,
            sender_id=admin_user.id,
            message_type=MessageType.SYSTEM_EVENT.value,
            body=note,
            metadata_json={
                "resolution_status": data.resolution_status,
                "fault_user_id": data.fault_user_id,
            },
            created_at=now,
        )
    )
    db.flush()

    recompute_user_trust(
        db,
        proposal.proposer_id,
        event_type=TrustEventType.DISPUTE_RESOLVED.value,
        ref_id=proposal.id,
        commit=False,
    )
    recompute_user_trust(
        db,
        listing.author_id,
        event_type=TrustEventType.DISPUTE_RESOLVED.value,
        ref_id=proposal.id,
        commit=False,
    )
    db.commit()
    db.refresh(proposal)
    return hydrate_proposals(db, [proposal], viewer_id=admin_user.id)[0]
