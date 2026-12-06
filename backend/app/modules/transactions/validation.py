from datetime import datetime

from sqlalchemy.orm import Session

from app.core.enums import CashPayer, ListingStatus, MessageType, SettlementMode
from app.core.errors import (
    ERR_CAPABILITY_NOT_FOUND,
    ERR_FORBIDDEN,
    ERR_LISTING_NOT_ACTIVE,
    ERR_NOT_FOUND,
    ERR_PROPOSAL_INVALID_SETTLEMENT,
    forbidden,
    not_found,
    unprocessable,
)
from app.core.geo import format_grosze_pln
from app.modules.identity.models import Capability
from app.modules.listings.models import Listing
from app.modules.transactions.models import ProposalMessage

_SETTLEMENT_LABELS: dict[SettlementMode, str] = {
    SettlementMode.BARTER_ONLY: "czysty barter (bez dopłaty)",
    SettlementMode.BARTER_WITH_CASH: "wymiana z opcją dopłaty w PLN",
    SettlementMode.CASH_ONLY: "płatność gotówką (PLN)",
}


def format_terms_summary(
    *,
    target_title: str,
    offered_label: str,
    settlement_mode: SettlementMode,
    cash_adjustment_grosze: int,
    cash_payer: CashPayer,
) -> str:
    settlement_label = _SETTLEMENT_LABELS.get(settlement_mode, settlement_mode.value)
    if settlement_mode == SettlementMode.CASH_ONLY:
        extra = f" ({offered_label})" if offered_label and offered_label != settlement_label else ""
        return (
            f"Warunki zakupu dla „{target_title}”: {settlement_label} "
            f"{format_grosze_pln(cash_adjustment_grosze)} po stronie kupującego{extra}."
        )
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
        f"rozliczenie: {settlement_label}, {cash_text}."
    )


def validate_settlement_against_listing(
    listing: Listing,
    settlement_mode: SettlementMode,
    cash_adjustment_grosze: int,
    cash_payer: CashPayer,
) -> None:
    if cash_adjustment_grosze == 0:
        if settlement_mode == SettlementMode.CASH_ONLY:
            raise unprocessable(
                ERR_PROPOSAL_INVALID_SETTLEMENT,
                "Tryb gotówkowy (CASH_ONLY) wymaga podania kwoty zakupu w PLN > 0.",
                {"cash_adjustment_grosze": "Podaj kwotę zakupu większą niż 0 zł."},
            )
        if cash_payer != CashPayer.NONE:
            raise unprocessable(
                ERR_PROPOSAL_INVALID_SETTLEMENT,
                "Dla zerowej dopłaty pole cash_payer musi mieć wartość NONE.",
                {"cash_payer": "Wymagane NONE przy zerowej dopłacie."},
            )
    if cash_adjustment_grosze > 0 and (
        settlement_mode == SettlementMode.BARTER_ONLY or cash_payer == CashPayer.NONE
    ):
        raise unprocessable(
            ERR_PROPOSAL_INVALID_SETTLEMENT,
            "Dopłata > 0 wymaga trybu BARTER_WITH_CASH lub CASH_ONLY oraz wskazania cash_payer.",
            {"cash_adjustment_grosze": "Niepoprawna konfiguracja dopłaty."},
        )
    if listing.settlement_mode == SettlementMode.BARTER_ONLY.value and (
        cash_adjustment_grosze > 0 or settlement_mode == SettlementMode.CASH_ONLY
    ):
        raise unprocessable(
            ERR_PROPOSAL_INVALID_SETTLEMENT,
            "To ogłoszenie akceptuje wyłącznie wymianę bezgotówkową (BARTER_ONLY).",
            {"cash_adjustment_grosze": "Ogłoszenie nie dopuszcza dopłaty w PLN."},
        )
    if (
        listing.settlement_mode == SettlementMode.CASH_ONLY.value
        and settlement_mode != SettlementMode.CASH_ONLY
    ):
        raise unprocessable(
            ERR_PROPOSAL_INVALID_SETTLEMENT,
            "To ogłoszenie dopuszcza wyłącznie płatność gotówką (CASH_ONLY).",
            {"settlement_mode": "Ogłoszenie wymaga rozliczenia gotówkowego."},
        )


def validate_offered_refs(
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


def add_terms_summary_message(
    db: Session,
    *,
    proposal_id: int,
    sender_id: int,
    target_listing: Listing,
    offered_listing: Listing | None,
    offered_capability: Capability | None,
    offered_summary: str,
    settlement_mode: SettlementMode,
    cash_adjustment_grosze: int,
    cash_payer: CashPayer,
    match_score: int,
    now: datetime,
    prefix: str = "",
) -> None:
    cash_fallback = (
        _SETTLEMENT_LABELS[SettlementMode.CASH_ONLY]
        if settlement_mode == SettlementMode.CASH_ONLY
        else ""
    )
    offered_label = (
        offered_listing.title
        if offered_listing
        else (
            offered_capability.code
            if offered_capability
            else (offered_summary or cash_fallback)
        )
    )
    terms_body = format_terms_summary(
        target_title=target_listing.title,
        offered_label=offered_label,
        settlement_mode=settlement_mode,
        cash_adjustment_grosze=cash_adjustment_grosze,
        cash_payer=cash_payer,
    )
    db.add(
        ProposalMessage(
            proposal_id=proposal_id,
            sender_id=sender_id,
            message_type=MessageType.TERMS_SUMMARY.value,
            body=f"{prefix}{terms_body}",
            metadata_json={
                "offered_listing_id": offered_listing.id if offered_listing else None,
                "offered_capability_id": offered_capability.id if offered_capability else None,
                "settlement_mode": settlement_mode.value,
                "cash_adjustment_grosze": cash_adjustment_grosze,
                "cash_payer": cash_payer.value,
                "computed_match_score": match_score,
            },
            created_at=now,
        )
    )
