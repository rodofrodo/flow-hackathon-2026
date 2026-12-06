import { useEffect, useState } from "react";
import {
  CAPABILITY_CODE_LABELS,
  CASH_PAYER_LABELS,
  DEFAULT_TRUST_SCORE,
  PROPOSAL_STATUS_META,
  SETTLEMENT_MODE_LABELS,
} from "../../config/constants.js";
import { proposalsApi, reputationApi } from "../../services/api/index.js";
import {
  AuthRequiredCard,
  ConfirmActionButton,
  EmptyStateCard,
} from "../../shared/ui/index.js";
import { formatDateTime, formatGroszeToPln } from "../../shared/utils/index.js";
import { getAuthorDisplayName } from "../listings/listingHelpers.js";
import ProposeExchangeModal from "./ProposeExchangeModal.jsx";

function ProposalCard({
  proposal,
  box,
  currentUser,
  onOpenAuthor,
  onProposalUpdated,
  onEditProposal,
  onTrustChanged,
}) {
  const [threadOpen, setThreadOpen] = useState(
    proposal.status === "PENDING" || proposal.status === "ACCEPTED",
  );
  const [messageText, setMessageText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [reviewOpen, setReviewOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [conditionOk, setConditionOk] = useState(true);
  const [timelinessOk, setTimelinessOk] = useState(true);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [pendingReasonAction, setPendingReasonAction] = useState("");
  const [actionReason, setActionReason] = useState("");

  const isAuthor = currentUser?.id === proposal.listing_author?.id;
  const isProposer = currentUser?.id === proposal.proposer?.id;
  const counterparty = isAuthor ? proposal.proposer : proposal.listing_author;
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

  const REASON_ACTION_META = {
    REJECT: {
      title: "Odrzuć propozycję wymiany",
      placeholder: "Opcjonalny powód odrzucenia (np. brak zgodności OEM, inna wycena)...",
      confirmLabel: "Potwierdź odrzucenie",
    },
    CANCEL: {
      title: "Anuluj zaakceptowaną wymianę",
      placeholder: "Opcjonalny powód anulowania (zostanie zapisany w wątku)...",
      confirmLabel: "Potwierdź anulowanie",
    },
    DISPUTE: {
      title: "Zgłoś spór do transakcji",
      placeholder: "Opisz powód sporu (np. niezgodny stan rdzenia, brak wysyłki)...",
      confirmLabel: "Potwierdź spór",
    },
  };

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
        setNotice("Obie strony potwierdziły wymianę — transakcja zakończona (COMPLETED).");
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
        messages: [...(proposal.messages || []), createdMsg],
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
    <article className="my-listing-card">
      <div className="listing-card-top">
        <div className="stack-sm min-w-0">
          <div className="flex-row">
            <span className={`pill-badge ${statusMeta.className}`}>{statusMeta.label}</span>
            <span className="pill-badge pill-blue">
              Dopasowanie: {proposal.computed_match_score}%
            </span>
            <span className="pill-badge pill-gray">
              {box === "incoming" ? "Otrzymana" : "Wysłana"}
            </span>
          </div>
          <h3 className="card-title-lg">{proposal.listing?.title}</h3>
          <div className="text-sm text-muted">
            Kontrahent:{" "}
            <button
              type="button"
              className="author-link-btn"
              onClick={() => onOpenAuthor?.(counterparty?.id)}
            >
              <strong>{getAuthorDisplayName(counterparty)}</strong>
            </button>{" "}
            • Zaufanie: <strong>{counterparty?.trust_score ?? DEFAULT_TRUST_SCORE}/100</strong>
          </div>
        </div>

        <div className="listing-value-box">
          <div className="listing-value-amount">
            {proposal.cash_adjustment_grosze > 0
              ? `Dopłata: ${formatGroszeToPln(proposal.cash_adjustment_grosze)}`
              : "Bez dopłaty"}
          </div>
          <div className="text-2xs text-muted">
            {CASH_PAYER_LABELS[proposal.cash_payer] || SETTLEMENT_MODE_LABELS[proposal.settlement_mode]}
          </div>
        </div>
      </div>

      <div className="form-section-box stack-sm text-sm">
        <div>
          <strong>Proponowana wymiana:</strong>{" "}
          {proposal.offered_listing
            ? `${proposal.offered_listing.title} (${formatGroszeToPln(proposal.offered_listing.estimated_value_grosze)})`
            : proposal.offered_capability_code
              ? CAPABILITY_CODE_LABELS[proposal.offered_capability_code] ||
                proposal.offered_capability_code
              : proposal.offered_summary}
        </div>
        {proposal.offered_summary && (proposal.offered_listing || proposal.offered_capability_code) && (
          <div className="text-muted">{proposal.offered_summary}</div>
        )}
        {proposal.status === "ACCEPTED" && (
          <div className="text-xs text-muted">
            Potwierdzenia realizacji: Ty ({myConfirmed ? "✓ potwierdzono" : "oczekuje"}) • Druga
            strona ({otherConfirmed ? "✓ potwierdzono" : "oczekuje"})
          </div>
        )}
      </div>

      {error && (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="alert-box alert-success" role="status">
          {notice}
        </div>
      )}

      <div className="my-listing-actions">
        <div className="flex-row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setThreadOpen((prev) => !prev)}
          >
            {threadOpen
              ? `Ukryj wątek (${proposal.messages?.length || 0})`
              : `Wątek ustaleń (${proposal.messages?.length || 0})`}
          </button>

          {proposal.status === "PENDING" && isProposer && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={Boolean(busyAction)}
              onClick={() => onEditProposal(proposal)}
            >
              Edytuj warunki
            </button>
          )}
        </div>

        <div className="flex-row">
          {proposal.status === "PENDING" && isAuthor && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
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
            </>
          )}

          {proposal.status === "PENDING" && isProposer && (
            <ConfirmActionButton
              label="Wycofaj"
              confirmLabel="Potwierdź wycofanie"
              busy={busyAction === "WITHDRAW"}
              disabled={Boolean(busyAction)}
              onConfirm={() => handleRespond("WITHDRAW")}
            />
          )}

          {proposal.status === "ACCEPTED" && (
            <>
              {!myConfirmed && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={Boolean(busyAction)}
                  onClick={handleConfirmCompletion}
                >
                  {busyAction === "CONFIRM" ? "Potwierdzanie..." : "Potwierdź realizację"}
                </button>
              )}
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={Boolean(busyAction)}
                onClick={() => openReasonPrompt("CANCEL")}
              >
                Anuluj wymianę
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={Boolean(busyAction)}
                onClick={() => openReasonPrompt("DISPUTE")}
              >
                Zgłoś spór
              </button>
            </>
          )}

          {proposal.status === "COMPLETED" && !hasSubmittedReview && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setReviewOpen((prev) => !prev)}
            >
              {reviewOpen ? "Zamknij ocenę" : "★ Wystaw ocenę"}
            </button>
          )}
          {proposal.status === "COMPLETED" && hasSubmittedReview && (
            <span className="pill-badge pill-green">✓ Ocena wystawiona</span>
          )}
        </div>
      </div>

      {pendingReasonAction && REASON_ACTION_META[pendingReasonAction] && (
        <form
          className="form-section-box stack-sm"
          onSubmit={(e) => {
            e.preventDefault();
            handleRespond(pendingReasonAction, actionReason);
          }}
        >
          <div className="field-label">{REASON_ACTION_META[pendingReasonAction].title}</div>
          <div className="field-group">
            <label className="field-label" htmlFor={`prop-reason-${proposal.id}`}>
              Powód (opcjonalnie — zapisze się w wątku ustaleń)
            </label>
            <input
              id={`prop-reason-${proposal.id}`}
              type="text"
              className="auth-input"
              maxLength={500}
              placeholder={REASON_ACTION_META[pendingReasonAction].placeholder}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
            />
          </div>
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
        <form className="form-section-box stack-sm" onSubmit={handleSubmitReview}>
          <div className="field-label">Ocena zakończonej transakcji</div>
          <div className="auth-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor={`rev-rating-${proposal.id}`}>
                Ocena (1–5)
              </label>
              <select
                id={`rev-rating-${proposal.id}`}
                className="auth-input"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
              >
                <option value={5}>5 — Wzorowa współpraca</option>
                <option value={4}>4 — Dobra współpraca</option>
                <option value={3}>3 — Przeciętna</option>
                <option value={2}>2 — Słaba</option>
                <option value={1}>1 — Poważne zastrzeżenia</option>
              </select>
            </div>
            <div className="field-group stack-sm">
              <label className="checklist-bool-card">
                <input
                  type="checkbox"
                  checked={conditionOk}
                  onChange={(e) => setConditionOk(e.target.checked)}
                />
                <span>Stan części / usługi zgodny z opisem</span>
              </label>
              <label className="checklist-bool-card">
                <input
                  type="checkbox"
                  checked={timelinessOk}
                  onChange={(e) => setTimelinessOk(e.target.checked)}
                />
                <span>Terminowa wysyłka / realizacja</span>
              </label>
            </div>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor={`rev-comment-${proposal.id}`}>
              Komentarz (opcjonalnie)
            </label>
            <textarea
              id={`rev-comment-${proposal.id}`}
              rows={2}
              maxLength={600}
              className="auth-input"
              placeholder="Opisz przebieg wymiany i jakość podzespołu..."
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
            />
          </div>
          <div className="flex-row">
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={busyAction === "REVIEW"}
            >
              {busyAction === "REVIEW" ? "Wysyłanie..." : "Zapisz ocenę"}
            </button>
          </div>
        </form>
      )}

      {threadOpen && (
        <div className="proposal-thread-box stack-sm">
          <div className="proposal-messages-list">
            {(proposal.messages || []).map((msg) => {
              const isMine = msg.sender_id === currentUser?.id;
              const isSystem = msg.message_type !== "TEXT";
              return (
                <div
                  key={msg.id}
                  className={`proposal-message-item ${isSystem ? "is-system" : isMine ? "is-mine" : ""}`}
                >
                  <div className="proposal-message-meta">
                    <span>
                      {msg.message_type === "TERMS_SUMMARY"
                        ? "📋 Podsumowanie warunków"
                        : msg.message_type === "SYSTEM_EVENT"
                          ? "⚙ Zdarzenie systemowe"
                          : isMine
                            ? "Ty"
                            : getAuthorDisplayName(counterparty)}
                    </span>
                    <span>{formatDateTime(msg.created_at)}</span>
                  </div>
                  <div className="text-sm">{msg.body}</div>
                </div>
              );
            })}
          </div>

          {canMessage && (
            <form className="proposal-reply-form" onSubmit={handleSendMessage}>
              <input
                type="text"
                className="auth-input"
                maxLength={2000}
                placeholder="Napisz wiadomość do wątku ustaleń..."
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
          )}
        </div>
      )}
    </article>
  );
}

export default function ProposalsView({
  user,
  myListings = [],
  myCapabilities = { capabilities: [] },
  activeBox: controlledBox,
  onBoxChange,
  onRequireAuth,
  onOpenAuthor,
  onTrustChanged,
}) {
  const [internalBox, setInternalBox] = useState(controlledBox || "incoming");
  const activeBox = controlledBox ?? internalBox;
  const setActiveBox = onBoxChange ?? setInternalBox;
  const [incoming, setIncoming] = useState([]);
  const [sent, setSent] = useState([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [editingProposal, setEditingProposal] = useState(null);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    Promise.all([proposalsApi.getIncomingProposals(), proposalsApi.getSentProposals()])
      .then(([incData, sentData]) => {
        if (!active) return;
        setIncoming(Array.isArray(incData) ? incData : []);
        setSent(Array.isArray(sentData) ? sentData : []);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się pobrać propozycji wymiany.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, reloadTick]);

  function handleRefreshProposals() {
    setLoading(true);
    setError("");
    setReloadTick((n) => n + 1);
  }

  if (!user) {
    return (
      <AuthRequiredCard
        title="Propozycje wymiany i negocjacje"
        description="Zaloguj się, aby przeglądać otrzymane i wysłane propozycje wymiany, rozmawiać z kontrahentami oraz potwierdzać realizację transakcji."
        onAction={onRequireAuth}
      />
    );
  }

  function replaceProposal(updated) {
    setIncoming((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setSent((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }

  const visibleList = activeBox === "incoming" ? incoming : sent;

  return (
    <div className="stack-lg">
      <div className="feed-toolbar">
        <div className="feed-toolbar-row">
          <div className="flex-row">
            <button
              type="button"
              className={`btn btn-sm ${activeBox === "incoming" ? "btn-primary" : ""}`}
              onClick={() => setActiveBox("incoming")}
            >
              Otrzymane ({incoming.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeBox === "sent" ? "btn-primary" : ""}`}
              onClick={() => setActiveBox("sent")}
            >
              Wysłane ({sent.length})
            </button>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            disabled={loading}
            onClick={handleRefreshProposals}
          >
            Odśwież
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="profile-card">Ładowanie propozycji wymiany z bazy danych...</div>
      ) : visibleList.length === 0 ? (
        <EmptyStateCard
          compact
          title={
            activeBox === "incoming"
              ? "Brak otrzymanych propozycji"
              : "Brak wysłanych propozycji"
          }
          description={
            activeBox === "incoming"
              ? "Gdy inne warsztaty lub kierowcy złożą propozycję do Twoich ogłoszeń, pojawią się tutaj."
              : "Przejdź do listy ogłoszeń i kliknij „Złóż propozycję wymiany”, aby rozpocząć ustalenia."
          }
        />
      ) : (
        <div className="stack-md">
          {visibleList.map((proposal) => (
            <ProposalCard
              key={proposal.id}
              proposal={proposal}
              box={activeBox}
              currentUser={user}
              onOpenAuthor={onOpenAuthor}
              onProposalUpdated={replaceProposal}
              onEditProposal={setEditingProposal}
              onTrustChanged={onTrustChanged}
            />
          ))}
        </div>
      )}

      {editingProposal && (
        <ProposeExchangeModal
          existingProposal={editingProposal}
          myListings={myListings}
          myCapabilities={myCapabilities}
          onClose={() => setEditingProposal(null)}
          onSuccess={(updated) => {
            replaceProposal(updated);
            setEditingProposal(null);
          }}
        />
      )}
    </div>
  );
}
