import { CAPABILITY_CODE_LABELS } from "../../../config/constants.js";
import { getMediaUrl } from "../../../services/api/index.js";
import { Avatar } from "../../../shared/ui/index.js";
import { formatDateTime, formatGroszeToPln } from "../../../shared/utils/index.js";
import { getAuthorDisplayName } from "../../listings/listingHelpers.js";
import {
  formatSystemMessageBody,
  getProposalOfferLabel,
} from "../proposalNotifications.js";

const SHORT_STATUS_META = {
  PENDING: { label: "Oczekuje", tone: "amber" },
  ACCEPTED: { label: "W realizacji", tone: "blue" },
  REJECTED: { label: "Odrzucona", tone: "red" },
  WITHDRAWN: { label: "Wycofana", tone: "gray" },
  COMPLETED: { label: "Zakończona", tone: "green" },
  DISPUTED: { label: "Spór", tone: "red" },
  CANCELLED: { label: "Anulowana", tone: "gray" },
};

export default function ProposalGridCard({
  proposal,
  direction,
  currentUserId,
  isUnread,
  onSelect,
}) {
  const counterparty = direction === "incoming" ? proposal.proposer : proposal.listing_author;
  const counterpartyName = getAuthorDisplayName(counterparty);
  const statusMeta = SHORT_STATUS_META[proposal.status] || {
    label: proposal.status,
    tone: "gray",
  };

  const messages = Array.isArray(proposal.messages) ? proposal.messages : [];
  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;
  const activityIso = lastMsg?.created_at || proposal.updated_at || proposal.created_at;

  const offerLabel = getProposalOfferLabel(proposal, CAPABILITY_CODE_LABELS);
  const cashText =
    proposal.cash_adjustment_grosze > 0
      ? `Dopłata ${formatGroszeToPln(proposal.cash_adjustment_grosze)}`
      : "Bez dopłaty";

  let lastMsgSnippet = "";
  if (lastMsg) {
    const cleanBody = formatSystemMessageBody(lastMsg.body).replace(/\s+/g, " ").trim();
    if (lastMsg.message_type === "TEXT") {
      const senderPrefix = lastMsg.sender_id === currentUserId ? "Ty: " : "";
      lastMsgSnippet = `${senderPrefix}${cleanBody}`;
    } else {
      lastMsgSnippet = cleanBody;
    }
  }

  return (
    <button
      type="button"
      className={`prop-card ${isUnread ? "is-unread" : ""}`}
      onClick={() => onSelect(proposal)}
    >
      <div className="prop-card-top">
        <div className="prop-card-badges">
          <span className={`prop-status-chip tone-${statusMeta.tone}`}>
            <span className="prop-status-dot" aria-hidden="true" />
            {statusMeta.label}
          </span>
          <span className="prop-dir-tag">
            {direction === "incoming" ? "Otrzymana" : "Wysłana"}
          </span>
        </div>

        <div className="prop-card-time-wrap">
          <span className="prop-card-time">{formatDateTime(activityIso)}</span>
          {isUnread && (
            <span
              className="prop-unread-dot"
              aria-label="Nowa wiadomość lub zmiana"
              title="Nowa aktywność"
            />
          )}
        </div>
      </div>

      <h3 className="prop-card-title">{proposal.listing?.title || "Ogłoszenie"}</h3>

      <div className="prop-card-offer">
        <span className="prop-card-offer-text">
          <span className="prop-muted-k">W zamian:</span> {offerLabel}
        </span>
        <span className="prop-cash-pill">{cashText}</span>
      </div>

      <div className="prop-card-footer">
        <div className="prop-card-party-wrap">
          <Avatar
            src={getMediaUrl(counterparty?.avatar_media_id)}
            name={counterpartyName}
            size="xs"
            verificationStatus={counterparty?.verification_status}
          />
          <span className="prop-card-party">{counterpartyName}</span>
        </div>

        <div className="prop-card-msg-meta">
          {lastMsgSnippet && <span className="prop-card-snippet">{lastMsgSnippet}</span>}
          <span className="prop-msg-count" title={`Wiadomości w wątku: ${messages.length}`}>
            {messages.length}
          </span>
        </div>
      </div>
    </button>
  );
}
