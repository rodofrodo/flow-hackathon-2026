from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.enums import (
    AccountType,
    CashPayer,
    ListingStatus,
    MessageType,
    ProposalAction,
    ProposalStatus,
    SettlementMode,
    TrustEventType,
    TrustTier,
    VerificationStatus,
)
from app.core.errors import (
    ERR_CAPABILITY_NOT_FOUND,
    ERR_FORBIDDEN,
    ERR_INVALID_TRANSITION,
    ERR_LISTING_NOT_ACTIVE,
    ERR_NOT_FOUND,
    ERR_PROPOSAL_ALREADY_EXISTS,
    ERR_PROPOSAL_INVALID_SETTLEMENT,
    ERR_PROPOSAL_SELF_TARGET,
    conflict,
    forbidden,
    not_found,
    unprocessable,
)
from app.core.geo import format_grosze_pln
from app.modules.identity.models import Capability, User
from app.modules.listings.models import Listing
from app.modules.listings.service import get_listing_or_404
from app.modules.matching.service import compute_match_for_user_and_listing
from app.modules.reputation.service import recompute_user_trust
from app.modules.transactions.models import Proposal, ProposalMessage
from app.modules.transactions.schemas import (
    AdminDisputeResolveRequest,
    ProposalCreateRequest,
    ProposalListingSummary,
    ProposalMessageCreateRequest,
    ProposalMessageResponse,
    ProposalPartySummary,
    ProposalRespondRequest,
    ProposalResponse,
    ProposalUpdateRequest,
)


def _format_terms_summary(
    *,
    target_title: str,
    offered_label: str,
    settlement_mode: SettlementMode,
    cash_adjustment_grosze: int,
    cash_payer: CashPayer,
) -> str:
    if cash_adjustment_grosze == 0:
        cash_text = "bez dopłaty pieniężnej (czysty barter)"
    elif cash_payer == CashPayer.PROPOSER:
        cash_text = (
            f"dopłata {format_grosze_pln(cash_adjustment_grosze)} "
            "po stronie składającego propozycję"
        )
    else:
        cash_text = (
            f"dopłata {format_grosze_pln(cash_adjustment_grosze)} po stronie autora ogłoszenia"
        )
    return (
        f"Warunki wymiany dla „{target_title}”: oferowane „{offered_label}”, "
        f"rozliczenie {settlement_mode.value}, {cash_text}."
    )


def _validate_settlement_against_listing(
    listing: Listing,
    settlement_mode: SettlementMode,
    cash_adjustment_grosze: int,
    cash_payer: CashPayer,
) -> None:
    if cash_adjustment_grosze == 0 and cash_payer != CashPayer.NONE:
        raise unprocessable(
            ERR_PROPOSAL_INVALID_SETTLEMENT,
            "Dla zerowej dopłaty pole cash_payer musi mieć wartość NONE.",
            {"cash_payer": "Wymagane NONE przy zerowej dopłacie."},
        )
    if cash_adjustment_grosze > 0 and (
        settlement_mode != SettlementMode.BARTER_WITH_CASH or cash_payer == CashPayer.NONE
    ):
        raise unprocessable(
            ERR_PROPOSAL_INVALID_SETTLEMENT,
            "Dopłata > 0 wymaga trybu BARTER_WITH_CASH i wskazania cash_payer.",
            {"cash_adjustment_grosze": "Niepoprawna konfiguracja dopłaty."},
        )
    if listing.settlement_mode == SettlementMode.BARTER_ONLY.value and cash_adjustment_grosze > 0:
        raise unprocessable(
            ERR_PROPOSAL_INVALID_SETTLEMENT,
            "To ogłoszenie akceptuje wyłącznie wymianę bezgotówkową (BARTER_ONLY).",
            {"cash_adjustment_grosze": "Ogłoszenie nie dopuszcza dopłaty w PLN."},
        )


def _validate_offered_refs(
    db: Session,
    proposer_id: int,
    target_listing_id: int,
    offered_listing_id: int | None,
    offered_capability_id: int | None,
) -> tuple[Listing | None, Capability | None]:
    offered_listing: Listing | None = None
    if offered_listing_id is not None:
        if offered_listing_id == target_listing_id:
            raise unprocessable(
                ERR_PROPOSAL_INVALID_SETTLEMENT,
                "Nie można zaoferować tego samego ogłoszenia.",
                {"offered_listing_id": "Wybierz własne ogłoszenie."},
            )
        offered_listing = db.query(Listing).filter(Listing.id == offered_listing_id).first()
        if offered_listing is None:
            raise not_found(ERR_NOT_FOUND, "Nie znaleziono oferowanego ogłoszenia.")
        if offered_listing.author_id != proposer_id:
            raise forbidden(ERR_FORBIDDEN, "Możesz zaoferować wyłącznie własne ogłoszenie.")
        if offered_listing.status != ListingStatus.ACTIVE.value:
            raise unprocessable(
                ERR_LISTING_NOT_ACTIVE,
                "Oferowane ogłoszenie musi mieć status ACTIVE.",
                {"offered_listing_id": "Ogłoszenie nie jest aktywne."},
            )

    offered_capability: Capability | None = None
    if offered_capability_id is not None:
        offered_capability = (
            db.query(Capability)
            .filter(Capability.id == offered_capability_id, Capability.is_active.is_(True))
            .first()
        )
        if offered_capability is None:
            raise unprocessable(
                ERR_CAPABILITY_NOT_FOUND,
                "Nie znaleziono wybranej specjalizacji warsztatowej.",
                {"offered_capability_id": "Niepoprawna specjalizacja."},
            )

    return offered_listing, offered_capability


def hydrate_proposals(db: Session, proposals: list[Proposal]) -> list[ProposalResponse]:
    if not proposals:
        return []

    proposal_ids = [p.id for p in proposals]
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
        msgs_map.setdefault(msg.proposal_id, []).append(
            ProposalMessageResponse(
                id=msg.id,
                proposal_id=msg.proposal_id,
                sender_id=msg.sender_id,
                message_type=MessageType(msg.message_type),
                body=msg.body,
                metadata=msg.metadata_json or {},
                created_at=msg.created_at,
            )
        )

    def _to_listing_summary(lst: Listing) -> ProposalListingSummary:
        return ProposalListingSummary(
            id=lst.id,
            title=lst.title,
            listing_type=lst.listing_type,
            part_category=lst.part_category,
            estimated_value_grosze=lst.estimated_value_grosze,
            oem_normalized=lst.oem_normalized,
            city=lst.city,
        )

    def _to_party(u: User) -> ProposalPartySummary:
        return ProposalPartySummary(
            id=u.id,
            account_type=AccountType(u.account_type),
            display_name=u.display_name,
            company_name=u.company_name,
            verification_status=VerificationStatus(u.verification_status),
            trust_score=u.trust_score,
            trust_tier=TrustTier(u.trust_tier),
        )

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
                listing=_to_listing_summary(target_listing),
                proposer_id=p.proposer_id,
                proposer=_to_party(proposer),
                listing_author=_to_party(author),
                offered_listing_id=p.offered_listing_id,
                offered_listing=_to_listing_summary(offered_listing) if offered_listing else None,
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
                messages=msgs_map.get(p.id, []),
                created_at=p.created_at,
                updated_at=p.updated_at,
            )
        )
    return results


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

    _validate_settlement_against_listing(
        listing,
        data.settlement_mode,
        data.cash_adjustment_grosze,
        data.cash_payer,
    )
    offered_listing, offered_capability = _validate_offered_refs(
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

    now = datetime.now(UTC)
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
    db.add(proposal)
    db.flush()

    offered_label = (
        offered_listing.title
        if offered_listing
        else (offered_capability.code if offered_capability else data.offered_summary)
    )
    terms_body = _format_terms_summary(
        target_title=listing.title,
        offered_label=offered_label,
        settlement_mode=data.settlement_mode,
        cash_adjustment_grosze=data.cash_adjustment_grosze,
        cash_payer=data.cash_payer,
    )
    db.add(
        ProposalMessage(
            proposal_id=proposal.id,
            sender_id=proposer.id,
            message_type=MessageType.TERMS_SUMMARY.value,
            body=terms_body,
            metadata_json={
                "offered_listing_id": data.offered_listing_id,
                "offered_capability_id": data.offered_capability_id,
                "settlement_mode": data.settlement_mode.value,
                "cash_adjustment_grosze": data.cash_adjustment_grosze,
                "cash_payer": data.cash_payer.value,
                "computed_match_score": match_eval.match_score,
            },
            created_at=now,
        )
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
    db.refresh(proposal)
    return hydrate_proposals(db, [proposal])[0]


def list_sent_proposals(db: Session, current_user: User) -> list[ProposalResponse]:
    rows = (
        db.query(Proposal)
        .filter(Proposal.proposer_id == current_user.id)
        .order_by(Proposal.updated_at.desc(), Proposal.id.desc())
        .all()
    )
    return hydrate_proposals(db, rows)


def list_incoming_proposals(db: Session, current_user: User) -> list[ProposalResponse]:
    rows = (
        db.query(Proposal)
        .join(Listing, Listing.id == Proposal.listing_id)
        .filter(Listing.author_id == current_user.id)
        .order_by(Proposal.updated_at.desc(), Proposal.id.desc())
        .all()
    )
    return hydrate_proposals(db, rows)


def _get_proposal_with_listing(db: Session, proposal_id: int) -> tuple[Proposal, Listing]:
    row = (
        db.query(Proposal, Listing)
        .join(Listing, Listing.id == Proposal.listing_id)
        .filter(Proposal.id == proposal_id)
        .first()
    )
    if row is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono propozycji wymiany.")
    return row


def get_proposal_detail(db: Session, proposal_id: int, current_user: User) -> ProposalResponse:
    proposal, listing = _get_proposal_with_listing(db, proposal_id)
    if current_user.id not in (proposal.proposer_id, listing.author_id):
        raise forbidden(ERR_FORBIDDEN, "Brak dostępu do tej propozycji wymiany.")
    return hydrate_proposals(db, [proposal])[0]


def update_proposal(
    db: Session,
    proposal_id: int,
    current_user: User,
    data: ProposalUpdateRequest,
) -> ProposalResponse:
    proposal, listing = _get_proposal_with_listing(db, proposal_id)
    if proposal.proposer_id != current_user.id:
        raise forbidden(ERR_FORBIDDEN, "Tylko autor propozycji może modyfikować jej warunki.")
    if proposal.status != ProposalStatus.PENDING.value:
        raise unprocessable(
            ERR_INVALID_TRANSITION,
            "Warunki można modyfikować wyłącznie dla propozycji w statusie PENDING.",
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
        next_offered_listing_id is None
        and next_offered_capability_id is None
        and not next_offered_summary
    ):
        raise unprocessable(
            detail="Propozycja musi zawierać oferowane ogłoszenie, specjalizację lub opis."
        )

    _validate_settlement_against_listing(listing, next_settlement, next_cash, next_payer)
    offered_listing, offered_capability = _validate_offered_refs(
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

    now = datetime.now(UTC)
    proposal.offered_listing_id = next_offered_listing_id
    proposal.offered_capability_id = next_offered_capability_id
    proposal.offered_summary = next_offered_summary
    proposal.settlement_mode = next_settlement.value
    proposal.cash_adjustment_grosze = next_cash
    proposal.cash_payer = next_payer.value
    proposal.computed_match_score = match_eval.match_score
    proposal.score_breakdown_snapshot = match_eval.score_breakdown.model_dump()
    proposal.updated_at = now

    offered_label = (
        offered_listing.title
        if offered_listing
        else (offered_capability.code if offered_capability else next_offered_summary)
    )
    terms_body = _format_terms_summary(
        target_title=listing.title,
        offered_label=offered_label,
        settlement_mode=next_settlement,
        cash_adjustment_grosze=next_cash,
        cash_payer=next_payer,
    )
    db.add(
        ProposalMessage(
            proposal_id=proposal.id,
            sender_id=current_user.id,
            message_type=MessageType.TERMS_SUMMARY.value,
            body=f"Zaktualizowano warunki. {terms_body}",
            metadata_json={
                "offered_listing_id": next_offered_listing_id,
                "offered_capability_id": next_offered_capability_id,
                "settlement_mode": next_settlement.value,
                "cash_adjustment_grosze": next_cash,
                "cash_payer": next_payer.value,
                "computed_match_score": match_eval.match_score,
            },
            created_at=now,
        )
    )
    current_user.last_active_at = now
    db.commit()
    db.refresh(proposal)
    return hydrate_proposals(db, [proposal])[0]


def post_proposal_message(
    db: Session,
    proposal_id: int,
    sender: User,
    data: ProposalMessageCreateRequest,
) -> ProposalMessageResponse:
    proposal, listing = _get_proposal_with_listing(db, proposal_id)
    if sender.id not in (proposal.proposer_id, listing.author_id):
        raise forbidden(ERR_FORBIDDEN, "Tylko uczestnicy propozycji mogą wysyłać wiadomości.")
    if proposal.status not in (
        ProposalStatus.PENDING.value,
        ProposalStatus.ACCEPTED.value,
        ProposalStatus.DISPUTED.value,
    ):
        raise unprocessable(
            ERR_INVALID_TRANSITION,
            "Nie można wysyłać wiadomości w zamkniętej propozycji.",
        )

    now = datetime.now(UTC)
    msg = ProposalMessage(
        proposal_id=proposal.id,
        sender_id=sender.id,
        message_type=MessageType.TEXT.value,
        body=data.body,
        metadata_json={},
        created_at=now,
    )
    proposal.updated_at = now
    sender.last_active_at = now
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return ProposalMessageResponse(
        id=msg.id,
        proposal_id=msg.proposal_id,
        sender_id=msg.sender_id,
        message_type=MessageType(msg.message_type),
        body=msg.body,
        metadata=msg.metadata_json or {},
        created_at=msg.created_at,
    )


def respond_to_proposal(
    db: Session,
    proposal_id: int,
    actor: User,
    data: ProposalRespondRequest,
) -> ProposalResponse:
    proposal, listing = _get_proposal_with_listing(db, proposal_id)
    is_author = actor.id == listing.author_id
    is_proposer = actor.id == proposal.proposer_id
    if not (is_author or is_proposer):
        raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do tej propozycji.")

    now = datetime.now(UTC)
    action = data.action
    recompute_targets: list[tuple[int, str]] = []

    if action == ProposalAction.ACCEPT:
        if not is_author:
            raise forbidden(ERR_FORBIDDEN, "Tylko autor ogłoszenia może zaakceptować propozycję.")
        if proposal.status != ProposalStatus.PENDING.value:
            raise unprocessable(
                ERR_INVALID_TRANSITION, "Akceptować można tylko propozycję PENDING."
            )
        proposal.status = ProposalStatus.ACCEPTED.value
        proposal.accepted_at = now
        event_text = "Autor ogłoszenia zaakceptował warunki wymiany."
    elif action == ProposalAction.REJECT:
        if not is_author:
            raise forbidden(ERR_FORBIDDEN, "Tylko autor ogłoszenia może odrzucić propozycję.")
        if proposal.status != ProposalStatus.PENDING.value:
            raise unprocessable(ERR_INVALID_TRANSITION, "Odrzucić można tylko propozycję PENDING.")
        proposal.status = ProposalStatus.REJECTED.value
        event_text = "Autor ogłoszenia odrzucił propozycję wymiany."
    elif action == ProposalAction.WITHDRAW:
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
            event_text = "Składający wycofał propozycję po wcześniejszej akceptacji."
        else:
            event_text = "Składający wycofał propozycję."
    elif action == ProposalAction.CANCEL:
        if proposal.status != ProposalStatus.ACCEPTED.value:
            raise unprocessable(
                ERR_INVALID_TRANSITION, "Anulować można tylko zaakceptowaną propozycję (ACCEPTED)."
            )
        proposal.status = ProposalStatus.CANCELLED.value
        proposal.fault_user_id = actor.id
        recompute_targets.append((actor.id, TrustEventType.LATE_WITHDRAWAL.value))
        event_text = "Zaakceptowana propozycja została anulowana przez jedną ze stron."
    elif action == ProposalAction.DISPUTE:
        if proposal.status != ProposalStatus.ACCEPTED.value:
            raise unprocessable(
                ERR_INVALID_TRANSITION, "Spór można zgłosić wyłącznie dla transakcji ACCEPTED."
            )
        proposal.status = ProposalStatus.DISPUTED.value
        proposal.disputed_at = now
        recompute_targets.append((proposal.proposer_id, TrustEventType.RECOMPUTED.value))
        recompute_targets.append((listing.author_id, TrustEventType.RECOMPUTED.value))
        event_text = "Zgłoszono spór dotyczący realizacji wymiany."
    else:
        raise unprocessable(ERR_INVALID_TRANSITION, "Nieobsługiwana akcja.")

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
            metadata_json={"action": action.value, "status_after": proposal.status},
            created_at=now,
        )
    )
    db.flush()

    for target_uid, evt in recompute_targets:
        recompute_user_trust(db, target_uid, event_type=evt, ref_id=proposal.id, commit=False)

    db.commit()
    db.refresh(proposal)
    return hydrate_proposals(db, [proposal])[0]


def confirm_proposal_completion(
    db: Session,
    proposal_id: int,
    actor: User,
) -> ProposalResponse:
    proposal, listing = _get_proposal_with_listing(db, proposal_id)
    is_author = actor.id == listing.author_id
    is_proposer = actor.id == proposal.proposer_id
    if not (is_author or is_proposer):
        raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do potwierdzenia tej transakcji.")
    if proposal.status != ProposalStatus.ACCEPTED.value:
        raise unprocessable(
            ERR_INVALID_TRANSITION,
            "Potwierdzić realizację można wyłącznie dla propozycji ACCEPTED.",
        )

    now = datetime.now(UTC)
    if is_proposer and proposal.proposer_confirmed_at is None:
        proposal.proposer_confirmed_at = now
    if is_author and proposal.author_confirmed_at is None:
        proposal.author_confirmed_at = now

    both_confirmed = (
        proposal.proposer_confirmed_at is not None and proposal.author_confirmed_at is not None
    )
    if both_confirmed:
        proposal.status = ProposalStatus.COMPLETED.value
        proposal.completed_at = now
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
    return hydrate_proposals(db, [proposal])[0]


def resolve_dispute_admin(
    db: Session,
    proposal_id: int,
    admin_user: User,
    data: AdminDisputeResolveRequest,
) -> ProposalResponse:
    proposal, listing = _get_proposal_with_listing(db, proposal_id)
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

    now = datetime.now(UTC)
    proposal.status = data.resolution_status
    proposal.fault_user_id = data.fault_user_id
    if data.resolution_status == ProposalStatus.COMPLETED.value:
        proposal.proposer_confirmed_at = proposal.proposer_confirmed_at or now
        proposal.author_confirmed_at = proposal.author_confirmed_at or now
        proposal.completed_at = now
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
    return hydrate_proposals(db, [proposal])[0]
