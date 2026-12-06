from sqlalchemy.orm import Session

from app.core.enums import MessageType, ProposalStatus
from app.core.errors import ERR_FORBIDDEN, ERR_INVALID_TRANSITION, forbidden, unprocessable
from app.core.time import utcnow
from app.modules.identity.models import User
from app.modules.transactions.hydration import get_proposal_with_listing, message_to_response
from app.modules.transactions.models import ProposalMessage
from app.modules.transactions.schemas import ProposalMessageCreateRequest, ProposalMessageResponse


def post_proposal_message(
    db: Session,
    proposal_id: int,
    sender: User,
    data: ProposalMessageCreateRequest,
) -> ProposalMessageResponse:
    proposal, listing = get_proposal_with_listing(db, proposal_id)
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

    now = utcnow()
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
    return message_to_response(msg)
