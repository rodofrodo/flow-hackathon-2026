import { useEffect, useRef, useState } from "react";
import {
  CAPABILITY_CODE_LABELS,
  CASH_PAYER_LABELS,
  DEFAULT_TRUST_SCORE,
  PROPOSAL_STATUS_META,
  SETTLEMENT_MODE_LABELS,
} from "../../../config/constants.js";
import { getMediaUrl, proposalsApi, reputationApi } from "../../../services/api/index.js";
import { Avatar, ConfirmActionButton } from "../../../shared/ui/index.js";
import { formatDateTime, formatGroszeToPln } from "../../../shared/utils/index.js";
import { getAuthorDisplayName } from "../../listings/listingHelpers.js";
import {
  formatSystemMessageBody,
  getProposalFingerprint,
  getProposalOfferLabel,
} from "../proposalNotifications.js";

const REASON_ACTION_META = {
  REJECT: {
    title: "Odrzuć propozycję wymiany",
    placeholder: "Opcjonalny powód odrzucenia...",
    confirmLabel: "Potwierdź odrzucenie",
  },
  CANCEL: {
    title: "Anuluj zaakceptowaną wymianę",
    placeholder: "Opcjonalny powód anulowania...",
    confirmLabel: "Potwierdź anulowanie",
  },
  DISPUTE: {
    title: "Zgłoś spór do transakcji",
    placeholder: "Opisz powód sporu (np. niezgodny stan części, brak wysyłki)...",
    confirmLabel: "Potwierdź spór",
  },
};

export default function ProposalDetailPane({
  proposal,
  direction,
  currentUser,
  onBack,
  onOpenAuthor,
  onProposalUpdated,
  onEditProposal,
  onTrustChanged,
  onMarkSeen,
}) {
  const [messageText, setMessageText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [pendingReasonAction, setPendingReasonAction] = useState("");
  const [actionReason, setActionReason] = useState("");

  const [reviewOpen, setReviewOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [conditionOk, setConditionOk] = useState(true);
  const [timelinessOk, setTimelinessOk] = useState(true);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const streamRef = useRef(null);
  const messages = Array.isArray(proposal.messages) ? proposal.messages : [];
  const fingerprint = getProposalFingerprint(proposal);

  useEffect(() => {
    onMarkSeen?.(proposal);
  }, [proposal, fingerprint, onMarkSeen]);

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.scrollTop = streamRef.current.scrollHeight;
    }
  }, [proposal.id, messages.length]);

  const isAuthor = currentUser?.id === proposal.listing_author?.id;
  const isProposer = currentUser?.id === proposal.proposer?.id;
  const counterparty = direction === "incoming" ? proposal.proposer : proposal.listing_author;
  const counterpartyName = getAuthorDisplayName(counterparty);

  const statusMeta = PROPOSAL_STATUS_META[proposal.status] || {
    label: proposal.status,
    className: "pill-gray",
  };

  const myConfirmed = isAuthor
    ? Boolean(proposal.author_confirmed_at)
    : Boolean(proposal.proposer_confirmed_at);
  const otherConfirmed = isAuthor
    ? Boolean(proposal.proposer_confirmed_at)
    : Boolean(proposal.author_confirmed_at);

  const canMessage = ["PENDING", "ACCEPTED", "DISPUTED"].includes(proposal.status);
  const hasSubmittedReview = Boolean(proposal.my_review_submitted) || reviewSubmitted;
  const offerLabel = getProposalOfferLabel(proposal, CAPABILITY_CODE_LABELS);
  const hasSeparateSummary =
    Boolean(proposal.offered_summary) &&
    Boolean(proposal.offered_listing || proposal.offered_capability_code);

  function openReasonPrompt(action) {
    setError("");
    setNotice("");
    setActionReason("");
    setPendingReasonAction((prev) => (prev === action ? "" : action));
  }

  async function handleRespond(action, reason = "") {
    setError("");
    setNotice("");
    setBusyAction(action);
    try {
      const updated = await proposalsApi.respondProposal(proposal.id, action, reason.trim());
      setPendingReasonAction("");
      setActionReason("");
      onProposalUpdated(updated);
      if (action === "WITHDRAW" || action === "CANCEL" || action === "DISPUTE") {
        onTrustChanged?.();
      }
    } catch (err) {
      setError(err.message || "Nie udało się zmienić statusu propozycji.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleConfirmCompletion() {
    setError("");
    setNotice("");
    setBusyAction("CONFIRM");
    try {
      const updated = await proposalsApi.confirmCompletion(proposal.id);
      onProposalUpdated(updated);
      if (updated.status === "COMPLETED") {
        setNotice("Obie strony potwierdziły wymianę — transakcja zakończona.");
        onTrustChanged?.();
      } else {
        setNotice("Zapisano Twoje potwierdzenie realizacji. Oczekiwanie na drugą stronę.");
      }
    } catch (err) {
      setError(err.message || "Nie udało się potwierdzić realizacji.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault();
    const clean = messageText.trim();
    if (!clean) return;
    setError("");
    setSendingMsg(true);
    try {
      const createdMsg = await proposalsApi.postMessage(proposal.id, clean);
      setMessageText("");
      onProposalUpdated({
        ...proposal,
        messages: [...messages, createdMsg],
      });
    } catch (err) {
      setError(err.message || "Nie udało się wysłać wiadomości.");
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    setError("");
    setBusyAction("REVIEW");
    try {
      await reputationApi.createReview(proposal.id, {
        rating: Number(rating),
        condition_as_described: conditionOk,
        timeliness_ok: timelinessOk,
        comment: reviewComment.trim(),
      });
      setReviewOpen(false);
      setReviewSubmitted(true);
      onProposalUpdated({ ...proposal, my_review_submitted: true });
      setNotice("Dodano ocenę kontrahenta. Wynik zaufania został przeliczony.");
      onTrustChanged?.();
    } catch (err) {
      setError(err.message || "Nie udało się zapisać oceny.");
    } finally {
      setBusyAction("");
    }
  }

  return (
    <div className="prop-detail-shell">
      <div className="detail-page-topbar">
        <button type="button" className="btn btn-sm btn-ghost" onClick={onBack}>
          ← Wszystkie propozycje
        </button>

        <div className="flex-row flex-center">
          <span className={`pill-badge ${statusMeta.className}`}>{statusMeta.label}</span>
          <span className="prop-dir-tag">
            {direction === "incoming" ? "Otrzymana" : "Wysłana"}
          </span>
        </div>
      </div>

      <div className="prop-detail-grid">
        <section className="profile-card prop-chat-card" aria-label="Wątek ustaleń">
          <div className="prop-chat-header">
            <div className="min-w-0">
              <h2 className="prop-chat-title">{proposal.listing?.title}</h2>
              <div className="text-xs text-subtle">
                Wątek ustaleń z {counterpartyName} • {messages.length} wpisów
              </div>
            </div>
          </div>

          <div ref={streamRef} className="prop-chat-stream">
            {messages.length === 0 ? (
              <div className="prop-chat-empty">
                Brak wiadomości. Napisz pierwszą wiadomość dotyczącą wymiany.
              </div>
            ) : (
              messages.map((msg, idx) => {
                if (msg.message_type !== "TEXT") {
                  return (
                    <div key={msg.id} className="prop-system-note">
                      <div className="prop-system-body">{formatSystemMessageBody(msg.body)}</div>
                      <span className="prop-system-time">{formatDateTime(msg.created_at)}</span>
                    </div>
                  );
                }

                const isMine = msg.sender_id === currentUser?.id;
                const prev = idx > 0 ? messages[idx - 1] : null;
                const showSender =
                  !prev || prev.message_type !== "TEXT" || prev.sender_id !== msg.sender_id;

                return (
                  <div
                    key={msg.id}
                    className={`prop-bubble-row ${isMine ? "is-mine" : "is-theirs"} ${showSender ? "has-head" : ""}`}
                  >
                    {showSender && (
                      <div className="prop-bubble-sender">
                        {isMine ? "Ty" : counterpartyName}
                      </div>
                    )}
                    <div className={`prop-bubble ${isMine ? "is-mine" : "is-theirs"}`}>
                      <div className="prop-bubble-text">{msg.body}</div>
                      <span className="prop-bubble-time">{formatDateTime(msg.created_at)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {canMessage ? (
            <form className="prop-reply-bar" onSubmit={handleSendMessage}>
              <input
                type="text"
                className="auth-input"
                maxLength={2000}
                placeholder="Napisz wiadomość..."
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={sendingMsg || !messageText.trim()}
              >
                {sendingMsg ? "Wysyłanie..." : "Wyślij"}
              </button>
            </form>
          ) : (
            <div className="prop-chat-closed">
              Wątek jest zamknięty dla nowych wiadomości ({statusMeta.label}).
            </div>
          )}
        </section>

        <aside className="profile-card prop-summary-card">
          <button
            type="button"
            className="prop-party-card-btn"
            onClick={() => onOpenAuthor?.(counterparty?.id)}
          >
            <Avatar
              src={getMediaUrl(counterparty?.avatar_media_id)}
              name={counterpartyName}
              size="sm"
              verificationStatus={counterparty?.verification_status}
            />
            <div className="min-w-0">
              <div className="prop-party-name">{counterpartyName}</div>
              <div className="text-xs text-muted">
                Zaufanie {counterparty?.trust_score ?? DEFAULT_TRUST_SCORE}/100 · Zobacz profil
              </div>
            </div>
          </button>

          <dl className="prop-terms-list">
            <div className="prop-term-row">
              <dt>Ogłoszenie</dt>
              <dd>{proposal.listing?.title}</dd>
            </div>
            <div className="prop-term-row">
              <dt>W zamian</dt>
              <dd>
                <div>{offerLabel}</div>
                {hasSeparateSummary && (
                  <div className="prop-term-sub">{proposal.offered_summary}</div>
                )}
              </dd>
            </div>
            <div className="prop-term-row">
              <dt>{proposal.settlement_mode === "CASH_ONLY" ? "Kwota" : "Dopłata"}</dt>
              <dd>
                <div>
                  {proposal.cash_adjustment_grosze > 0
                    ? formatGroszeToPln(proposal.cash_adjustment_grosze)
                    : "Bez dopłaty"}
                </div>
                <div className="prop-term-sub">
                  {proposal.settlement_mode === "CASH_ONLY"
                    ? SETTLEMENT_MODE_LABELS.CASH_ONLY
                    : CASH_PAYER_LABELS[proposal.cash_payer] ||
                      SETTLEMENT_MODE_LABELS[proposal.settlement_mode]}
                </div>
              </dd>
            </div>
            {proposal.computed_match_score != null && (
              <div className="prop-term-row">
                <dt>Dopasowanie</dt>
                <dd>{proposal.computed_match_score}%</dd>
              </div>
            )}
            {proposal.status === "ACCEPTED" && (
              <div className="prop-term-row">
                <dt>Potwierdzenia</dt>
                <dd>
                  Ty: {myConfirmed ? "✓ tak" : "oczekuje"} · Kontrahent:{" "}
                  {otherConfirmed ? "✓ tak" : "oczekuje"}
                </dd>
              </div>
            )}
          </dl>

          {error && (
            <div className="alert-box alert-error mb-0" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="alert-box alert-success mb-0" role="status">
              {notice}
            </div>
          )}

          <div className="prop-actions-stack">
            {proposal.status === "PENDING" && isAuthor && (
              <div className="prop-action-row">
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleRespond("ACCEPT")}
                >
                  {busyAction === "ACCEPT" ? "Akceptowanie..." : "Akceptuj propozycję"}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => openReasonPrompt("REJECT")}
                >
                  Odrzuć
                </button>
              </div>
            )}

            {proposal.status === "PENDING" && isProposer && (
              <div className="prop-action-row">
                <button
                  type="button"
                  className="btn btn-full"
                  disabled={Boolean(busyAction)}
                  onClick={() => onEditProposal(proposal)}
                >
                  Edytuj warunki
                </button>
                <ConfirmActionButton
                  label="Wycofaj"
                  confirmLabel="Potwierdź"
                  busy={busyAction === "WITHDRAW"}
                  disabled={Boolean(busyAction)}
                  onConfirm={() => handleRespond("WITHDRAW")}
                />
              </div>
            )}

            {proposal.status === "ACCEPTED" && (
              <>
                {!myConfirmed && (
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={Boolean(busyAction)}
                    onClick={handleConfirmCompletion}
                  >
                    {busyAction === "CONFIRM" ? "Potwierdzanie..." : "Potwierdź realizację"}
                  </button>
                )}
                <div className="prop-action-row">
                  <button
                    type="button"
                    className="btn btn-sm btn-full"
                    disabled={Boolean(busyAction)}
                    onClick={() => openReasonPrompt("CANCEL")}
                  >
                    Anuluj wymianę
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm btn-full"
                    disabled={Boolean(busyAction)}
                    onClick={() => openReasonPrompt("DISPUTE")}
                  >
                    Zgłoś spór
                  </button>
                </div>
              </>
            )}

            {proposal.status === "COMPLETED" && !hasSubmittedReview && (
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => setReviewOpen((prev) => !prev)}
              >
                {reviewOpen ? "Zamknij formularz oceny" : "★ Wystaw ocenę"}
              </button>
            )}

            {proposal.status === "COMPLETED" && hasSubmittedReview && (
              <span className="pill-badge pill-green">✓ Ocena wystawiona</span>
            )}
          </div>

          {pendingReasonAction && REASON_ACTION_META[pendingReasonAction] && (
            <form
              className="prop-inline-panel"
              onSubmit={(e) => {
                e.preventDefault();
                handleRespond(pendingReasonAction, actionReason);
              }}
            >
              <div className="field-label">{REASON_ACTION_META[pendingReasonAction].title}</div>
              <input
                id={`prop-reason-${proposal.id}`}
                type="text"
                className="auth-input"
                maxLength={500}
                placeholder={REASON_ACTION_META[pendingReasonAction].placeholder}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
              />
              <div className="flex-row">
                <button
                  type="submit"
                  className="btn btn-danger btn-sm"
                  disabled={Boolean(busyAction)}
                >
                  {busyAction === pendingReasonAction
                    ? "Przetwarzanie..."
                    : REASON_ACTION_META[pendingReasonAction].confirmLabel}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => {
                    setPendingReasonAction("");
                    setActionReason("");
                  }}
                >
                  Anuluj
                </button>
              </div>
            </form>
          )}

          {reviewOpen && proposal.status === "COMPLETED" && (
            <form className="prop-inline-panel" onSubmit={handleSubmitReview}>
              <div className="field-label">Ocena zakończonej transakcji</div>

              <div className="prop-star-picker" role="radiogroup" aria-label="Ocena gwiazdkowa">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    role="radio"
                    aria-checked={rating === star}
                    aria-label={`${star} na 5`}
                    className={`prop-star-btn ${star <= rating ? "active" : ""}`}
                    onClick={() => setRating(star)}
                  >
                    ★
                  </button>
                ))}
                <span className="text-xs text-muted">{rating}/5</span>
              </div>

              <div className="chip-grid">
                <button
                  type="button"
                  aria-pressed={conditionOk}
                  className={`lf-check-chip ${conditionOk ? "active" : ""}`}
                  onClick={() => setConditionOk((prev) => !prev)}
                >
                  <span className="lf-check-box" aria-hidden="true">
                    {conditionOk ? "✓" : ""}
                  </span>
                  <span>Stan zgodny z opisem</span>
                </button>
                <button
                  type="button"
                  aria-pressed={timelinessOk}
                  className={`lf-check-chip ${timelinessOk ? "active" : ""}`}
                  onClick={() => setTimelinessOk((prev) => !prev)}
                >
                  <span className="lf-check-box" aria-hidden="true">
                    {timelinessOk ? "✓" : ""}
                  </span>
                  <span>Terminowa realizacja</span>
                </button>
              </div>

              <textarea
                id={`rev-comment-${proposal.id}`}
                rows={2}
                maxLength={600}
                className="field-textarea lf-condition-notes"
                placeholder="Opisz przebieg wymiany i jakość podzespołu..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />

              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={busyAction === "REVIEW"}
              >
                {busyAction === "REVIEW" ? "Wysyłanie..." : "Zapisz ocenę"}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
