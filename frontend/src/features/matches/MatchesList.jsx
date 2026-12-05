import { useMemo, useState } from "react";
import { PROPOSAL_STATUS_META, QUICK_CANDIDATE_REPLIES } from "../../config/constants.js";
import { matchesApi } from "../../services/api/index.js";
import { useAsyncAction } from "../../shared/hooks/index.js";
import {
  AuthRequiredCard,
  ConfirmActionButton,
  EmptyStateCard,
  FilterToolbar,
  StatsGrid,
} from "../../shared/ui/index.js";
import { formatDateTime } from "../../shared/utils/index.js";
import ScoreBreakdown from "../listings/components/ScoreBreakdown.jsx";
import EditProposalModal from "./EditProposalModal.jsx";
import ProposalDetailsGrid from "./components/ProposalDetailsGrid.jsx";
import ProposalReplyBox from "./components/ProposalReplyBox.jsx";
import ProposalThread from "./components/ProposalThread.jsx";

const FILTER_TABS = [
  { id: "ALL", label: "Wszystkie" },
  { id: "PENDING", label: "Oczekujące" },
  { id: "ACCEPTED", label: "Zaakceptowane" },
  { id: "REJECTED", label: "Odrzucone" },
  { id: "WITHDRAWN", label: "Wycofane" },
  { id: "COMPLETED", label: "Zakończone" },
];

export default function MatchesList({
  user,
  matches,
  listings = [],
  onGoToFeed,
  onRequireAuth,
  onDataChanged,
  onReproposeListing,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const [editingMatch, setEditingMatch] = useState(null);

  const { busyId, notice, error, setNotice, runAction } = useAsyncAction(onDataChanged);

  const listingsById = useMemo(
    () => new Map(listings.map((item) => [item.id, item])),
    [listings],
  );

  const statusCounts = useMemo(() => {
    const counts = {
      ALL: matches.length,
      PENDING: 0,
      ACCEPTED: 0,
      REJECTED: 0,
      WITHDRAWN: 0,
      COMPLETED: 0,
    };
    for (const match of matches) {
      if (counts[match.status] !== undefined) {
        counts[match.status] += 1;
      }
    }
    return counts;
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return matches.filter((match) => {
      if (statusFilter !== "ALL" && match.status !== statusFilter) return false;
      if (!q) return true;
      return (
        match.listing_title?.toLowerCase().includes(q) ||
        match.author_name?.toLowerCase().includes(q) ||
        match.note?.toLowerCase().includes(q) ||
        (match.offered_items || []).some((i) => i.name?.toLowerCase().includes(q)) ||
        (match.auto_included_skills || []).some((s) => s.name?.toLowerCase().includes(q))
      );
    });
  }, [matches, statusFilter, searchQuery]);

  if (!user) {
    return (
      <AuthRequiredCard
        title="Zarządzanie wysłanymi propozycjami"
        message="Zaloguj się, aby zarządzać swoimi odpowiedziami na ogłoszenia, edytować oferty i rozmawiać z wystawiającymi."
        onRequireAuth={onRequireAuth}
      />
    );
  }

  function handleSendMessage(match) {
    const text = (replyDrafts[match.id] || "").trim();
    if (!text) return;
    runAction(
      match.id,
      async () => {
        await matchesApi.sendCandidateMessage(match.id, text);
        setReplyDrafts((prev) => ({ ...prev, [match.id]: "" }));
      },
      {
        successMessage: `Wysłano wiadomość w sprawie „${match.listing_title}”.`,
        fallbackError: "Nie udało się wysłać wiadomości.",
      },
    );
  }

  function handleWithdraw(match) {
    return runAction(match.id, () => matchesApi.withdrawMatch(match.id), {
      successMessage: `Wycofano propozycję dla „${match.listing_title}”.`,
      fallbackError: "Nie udało się wycofać propozycji.",
    });
  }

  function handleComplete(match) {
    return runAction(match.id, () => matchesApi.completeMatch(match.id), {
      successMessage: `Oznaczono wymianę „${match.listing_title}” jako zakończoną.`,
      fallbackError: "Nie udało się oznaczyć wymiany jako zakończonej.",
    });
  }

  function handleDelete(match) {
    return runAction(match.id, () => matchesApi.deleteMatch(match.id), {
      successMessage: `Usunięto wpis „${match.listing_title}” z listy.`,
      fallbackError: "Nie udało się usunąć propozycji.",
    });
  }

  const editingTargetListing = editingMatch ? listingsById.get(editingMatch.listing_id) || null : null;

  return (
    <div>
      <section className="profile-card">
        <div className="panel-card-header">
          <div>
            <h2>Zarządzanie wysłanymi propozycjami</h2>
            <p className="app-subtitle">
              Modyfikuj swoje odpowiedzi na czyjeś ogłoszenia, pisz z autorami, wycofuj zgłoszenia
              lub kończ zrealizowane wymiany.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onGoToFeed}>
            ← Przeglądaj ogłoszenia
          </button>
        </div>

        <StatsGrid
          items={[
            { label: "Wszystkie wysłane", value: statusCounts.ALL },
            {
              label: "Oczekujące",
              value: statusCounts.PENDING,
              accent: statusCounts.PENDING > 0 ? "amber" : undefined,
            },
            { label: "Zaakceptowane", value: statusCounts.ACCEPTED, accent: "green" },
            { label: "Zakończone", value: statusCounts.COMPLETED, accent: "blue" },
          ]}
        />

        {matches.length > 0 && (
          <FilterToolbar
            tabs={FILTER_TABS}
            activeTab={statusFilter}
            onTabChange={setStatusFilter}
            counts={statusCounts}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Szukaj po ogłoszeniu, autorze lub zasobie..."
          />
        )}
      </section>

      {notice && <div className="alert-box alert-success">{notice}</div>}
      {error && <div className="alert-box alert-error">{error}</div>}

      {matches.length === 0 ? (
        <EmptyStateCard
          title="Nie wysłałeś jeszcze żadnej propozycji wymiany"
          description="Wybierz interesujące ogłoszenie na tablicy i kliknij „Zaproponuj wymianę”."
          actionLabel="Przeglądaj dopasowane ogłoszenia"
          onAction={onGoToFeed}
        />
      ) : filteredMatches.length === 0 ? (
        <EmptyStateCard
          compact
          description="Brak wysłanych propozycji pasujących do wybranych filtrów."
          actionLabel="Pokaż wszystkie"
          variant="secondary"
          onAction={() => {
            setStatusFilter("ALL");
            setSearchQuery("");
          }}
        />
      ) : (
        <div className="match-list">
          {filteredMatches.map((match) => {
            const badge = PROPOSAL_STATUS_META[match.status] || {
              label: match.status,
              className: "pill-gray",
              cardClass: "",
            };
            const isOpen = expandedId === match.id;
            const sentDate = formatDateTime(match.created_at);
            const draft = replyDrafts[match.id] || "";
            const isBusy = busyId === match.id;
            const canChat = match.status === "PENDING" || match.status === "ACCEPTED";
            const targetListing = listingsById.get(match.listing_id) || null;

            return (
              <article key={match.id} className={`incoming-proposal-card ${badge.cardClass}`}>
                <div className="panel-card-header" style={{ marginBottom: "12px" }}>
                  <div>
                    <h3 style={{ fontSize: "18px", marginBottom: "4px", color: "#0f172a" }}>
                      {match.listing_title}
                    </h3>
                    <div style={{ fontSize: "13px", color: "#475569" }}>
                      Autor ogłoszenia: <strong>{match.author_name || "Wystawiający"}</strong>
                      {sentDate ? ` • Wysłano: ${sentDate}` : ""}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <span className={`pill-badge ${badge.className}`}>{badge.label}</span>
                    <span className="match-score-pill">{match.match_score} pkt</span>
                  </div>
                </div>

                <ProposalDetailsGrid match={match} />

                <ProposalThread
                  match={match}
                  viewerRole="candidate"
                  sentDate={sentDate}
                  authorName={match.author_name || "Autor"}
                />

                {canChat && (
                  <ProposalReplyBox
                    quickReplies={QUICK_CANDIDATE_REPLIES}
                    draft={draft}
                    onDraftChange={(val) =>
                      setReplyDrafts((prev) => ({ ...prev, [match.id]: val }))
                    }
                    onSend={() => handleSendMessage(match)}
                    placeholder="Napisz wiadomość do autora ogłoszenia..."
                    busy={isBusy}
                  />
                )}

                <div className="my-listing-actions">
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    {match.status === "PENDING" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={isBusy}
                          onClick={() => setEditingMatch(match)}
                        >
                          ✏️ Zmień propozycję
                        </button>
                        <ConfirmActionButton
                          label="✕ Wycofaj propozycję"
                          confirmLabel="Potwierdź wycofanie"
                          busyLabel="Wycofywanie..."
                          busy={isBusy}
                          onConfirm={() => handleWithdraw(match)}
                        />
                      </>
                    )}

                    {match.status === "ACCEPTED" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isBusy}
                          onClick={() => handleComplete(match)}
                        >
                          ★ Potwierdź zakończenie wymiany
                        </button>
                        <ConfirmActionButton
                          label="✕ Wycofaj się z wymiany"
                          confirmLabel="Potwierdź rezygnację"
                          busyLabel="Wycofywanie..."
                          busy={isBusy}
                          onConfirm={() => handleWithdraw(match)}
                        />
                      </>
                    )}

                    {(match.status === "WITHDRAWN" || match.status === "REJECTED") &&
                      targetListing &&
                      onReproposeListing && (
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          disabled={isBusy}
                          onClick={() => onReproposeListing(targetListing)}
                        >
                          ↺ Wyślij nową propozycję
                        </button>
                      )}

                    {(match.status === "WITHDRAWN" ||
                      match.status === "REJECTED" ||
                      match.status === "COMPLETED") && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={isBusy}
                        onClick={() => handleDelete(match)}
                      >
                        🗑 Usuń z historii
                      </button>
                    )}
                  </div>

                  {match.score_breakdown && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setExpandedId(isOpen ? null : match.id)}
                    >
                      {isOpen ? "Ukryj rozbicie ▲" : "Zobacz rozbicie punktacji ▼"}
                    </button>
                  )}
                </div>

                <ScoreBreakdown breakdown={match.score_breakdown} open={isOpen} />
              </article>
            );
          })}
        </div>
      )}

      {editingMatch && (
        <EditProposalModal
          match={editingMatch}
          listing={editingTargetListing}
          onClose={() => setEditingMatch(null)}
          onSaved={async (updated) => {
            setEditingMatch(null);
            setNotice(
              `Zaktualizowano propozycję dla „${updated.listing_title}” (nowy wynik: ${updated.match_score} pkt).`,
            );
            if (onDataChanged) await onDataChanged();
          }}
        />
      )}
    </div>
  );
}
