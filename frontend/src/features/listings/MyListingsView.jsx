import { useMemo, useState } from "react";
import {
  LISTING_STATUS_META,
  PILLAR_LABELS,
  PROPOSAL_STATUS_META,
  QUICK_AUTHOR_REPLIES,
} from "../../config/constants.js";
import { listingsApi, matchesApi } from "../../services/api/index.js";
import { useAsyncAction } from "../../shared/hooks/index.js";
import {
  AuthRequiredCard,
  Avatar,
  CollapseReveal,
  ConfirmActionButton,
  EmptyStateCard,
  FilterToolbar,
  StatsGrid,
} from "../../shared/ui/index.js";
import { formatDateTime } from "../../shared/utils/index.js";
import ProposalDetailsGrid from "../matches/components/ProposalDetailsGrid.jsx";
import ProposalReplyBox from "../matches/components/ProposalReplyBox.jsx";
import ProposalThread from "../matches/components/ProposalThread.jsx";
import EditListingModal from "./EditListingModal.jsx";
import ListingItemsColumns from "./components/ListingItemsColumns.jsx";
import ScoreBreakdown from "./components/ScoreBreakdown.jsx";

const FILTER_TABS = [
  { id: "ALL", label: "Wszystkie" },
  { id: "ACTIVE", label: "Aktywne" },
  { id: "WITH_PENDING", label: "Z oczekującymi" },
  { id: "INACTIVE", label: "Wstrzymane / zakończone" },
];

export default function MyListingsView({
  user,
  myListings,
  incomingMatches,
  onRequireAuth,
  onGoToCreate,
  onDataChanged,
}) {
  const [filterTab, setFilterTab] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [openProposalsMap, setOpenProposalsMap] = useState({});
  const [openBreakdownMap, setOpenBreakdownMap] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [editingListing, setEditingListing] = useState(null);

  const listingAction = useAsyncAction(onDataChanged);
  const matchAction = useAsyncAction(onDataChanged);

  const matchesByListingId = useMemo(() => {
    const map = new Map();
    for (const match of incomingMatches) {
      const list = map.get(match.listing_id) || [];
      list.push(match);
      map.set(match.listing_id, list);
    }
    return map;
  }, [incomingMatches]);

  const stats = useMemo(() => {
    const activeListings = myListings.filter((l) => (l.status || "ACTIVE") === "ACTIVE").length;
    let pendingProposals = 0;
    let acceptedProposals = 0;
    let completedProposals = 0;
    for (const match of incomingMatches) {
      if (match.status === "PENDING") pendingProposals += 1;
      else if (match.status === "ACCEPTED") acceptedProposals += 1;
      else if (match.status === "COMPLETED") completedProposals += 1;
    }
    return { activeListings, pendingProposals, acceptedProposals, completedProposals };
  }, [myListings, incomingMatches]);

  const filterCounts = useMemo(() => {
    let active = 0;
    let withPending = 0;
    let inactive = 0;
    for (const listing of myListings) {
      const st = listing.status || "ACTIVE";
      if (st === "ACTIVE") active += 1;
      else inactive += 1;
      if ((matchesByListingId.get(listing.id) || []).some((m) => m.status === "PENDING")) {
        withPending += 1;
      }
    }
    return {
      ALL: myListings.length,
      ACTIVE: active,
      WITH_PENDING: withPending,
      INACTIVE: inactive,
    };
  }, [myListings, matchesByListingId]);

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myListings.filter((listing) => {
      const st = listing.status || "ACTIVE";
      const hasPending = (matchesByListingId.get(listing.id) || []).some(
        (m) => m.status === "PENDING",
      );
      if (filterTab === "ACTIVE" && st !== "ACTIVE") return false;
      if (filterTab === "WITH_PENDING" && !hasPending) return false;
      if (filterTab === "INACTIVE" && st === "ACTIVE") return false;
      if (!q) return true;
      return (
        listing.title?.toLowerCase().includes(q) ||
        listing.description?.toLowerCase().includes(q) ||
        (listing.offering || []).some((i) => i.name?.toLowerCase().includes(q)) ||
        (listing.wanting || []).some((i) => i.name?.toLowerCase().includes(q))
      );
    });
  }, [myListings, matchesByListingId, filterTab, searchQuery]);

  if (!user) {
    return (
      <AuthRequiredCard
        title="Moje ogłoszenia i propozycje"
        message="Zaloguj się, aby zarządzać swoimi ogłoszeniami oraz przeglądać propozycje wymiany od innych użytkowników."
        onRequireAuth={onRequireAuth}
      />
    );
  }

  function handleStatusChange(listing, nextStatus) {
    const labels = {
      ACTIVE: "wznowiono publikację",
      PAUSED: "wstrzymano",
      CLOSED: "oznaczono jako zakończone",
    };
    return listingAction.runAction(
      listing.id,
      () => listingsApi.updateListing(listing.id, { status: nextStatus }),
      {
        successMessage: `Ogłoszenie „${listing.title}” — ${labels[nextStatus] || "zaktualizowano"}.`,
        fallbackError: "Nie udało się zmienić statusu ogłoszenia.",
      },
    );
  }

  function handleDeleteListing(listing) {
    return listingAction.runAction(
      listing.id,
      () => listingsApi.deleteListing(listing.id),
      {
        successMessage: `Usunięto ogłoszenie „${listing.title}”.`,
        fallbackError: "Nie udało się usunąć ogłoszenia.",
      },
    );
  }

  function handleRespondToMatch(match, action) {
    const messageText = (replyDrafts[match.id] || "").trim();
    if (action === "REPLY" && !messageText) {
      matchAction.setError("Wpisz odpowiedź lub wybierz szybką podpowiedź przed wysłaniem.");
      return;
    }

    const candidateLabel = match.candidate_name || "użytkownika";
    const feedbackByAction = {
      ACCEPT: `Zaakceptowano propozycję od ${candidateLabel}.`,
      REJECT: `Odrzucono propozycję od ${candidateLabel}.`,
      COMPLETE: `Oznaczono wymianę z ${match.candidate_name || "użytkownikiem"} jako zakończoną!`,
      REPLY: `Wysłano odpowiedź do ${candidateLabel}.`,
    };

    return matchAction.runAction(
      match.id,
      async () => {
        await matchesApi.respondToMatch(match.id, { action, message: messageText });
        setReplyDrafts((prev) => ({ ...prev, [match.id]: "" }));
      },
      {
        successMessage: feedbackByAction[action] || "Zaktualizowano propozycję.",
        fallbackError: "Nie udało się zapisać odpowiedzi na propozycję.",
      },
    );
  }

  const notice = listingAction.notice || matchAction.notice;
  const error = listingAction.error || matchAction.error;

  return (
    <div>
      <section className="profile-card">
        <div className="panel-card-header">
          <div>
            <h2>Moje ogłoszenia i propozycje</h2>
            <p className="app-subtitle">
              Edytuj wystawione oferty, wstrzymuj je lub zamykaj oraz odpowiadaj na zgłoszenia
              wymiany.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoToCreate}>
            + Dodaj ogłoszenie
          </button>
        </div>

        <StatsGrid
          items={[
            { label: "Aktywne ogłoszenia", value: stats.activeListings },
            {
              label: "Oczekujące propozycje",
              value: stats.pendingProposals,
              accent: stats.pendingProposals > 0 ? "amber" : undefined,
            },
            { label: "Zaakceptowane wymiany", value: stats.acceptedProposals, accent: "green" },
            { label: "Zakończone wymiany", value: stats.completedProposals, accent: "blue" },
          ]}
        />

        {myListings.length > 0 && (
          <FilterToolbar
            tabs={FILTER_TABS}
            activeTab={filterTab}
            onTabChange={setFilterTab}
            counts={filterCounts}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Szukaj w moich ogłoszeniach..."
          />
        )}
      </section>

      {notice && <div className="alert-box alert-success">{notice}</div>}
      {error && <div className="alert-box alert-error">{error}</div>}

      {myListings.length === 0 ? (
        <EmptyStateCard
          title="Nie masz jeszcze żadnych ogłoszeń"
          description="Dodaj swoją pierwszą ofertę wymiany, aby inni użytkownicy mogli wysyłać Ci propozycje."
          actionLabel="+ Dodaj pierwsze ogłoszenie"
          onAction={onGoToCreate}
        />
      ) : filteredListings.length === 0 ? (
        <EmptyStateCard
          compact
          description="Brak ogłoszeń spełniających wybrane kryteria filtrowania."
          actionLabel="Pokaż wszystkie"
          variant="secondary"
          onAction={() => {
            setFilterTab("ALL");
            setSearchQuery("");
          }}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {filteredListings.map((listing) => {
            const listingStatus = listing.status || "ACTIVE";
            const statusMeta = LISTING_STATUS_META[listingStatus] || LISTING_STATUS_META.ACTIVE;
            const listMatches = matchesByListingId.get(listing.id) || [];
            const pendingCount = listMatches.filter((m) => m.status === "PENDING").length;
            const isProposalsOpen =
              openProposalsMap[listing.id] !== undefined
                ? openProposalsMap[listing.id]
                : pendingCount > 0;
            const isBusy = listingAction.busyId === listing.id;
            const isStrict = listing.availability_mode === "STRICT";

            return (
              <article
                key={listing.id}
                className={`my-listing-card ${
                  listingStatus === "PAUSED"
                    ? "paused"
                    : listingStatus === "CLOSED"
                      ? "closed"
                      : ""
                }`}
              >
                <div className="listing-card-top">
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <span className={`pill-badge ${statusMeta.className}`}>{statusMeta.label}</span>
                    <span className="pill-badge pill-gray">
                      {PILLAR_LABELS[listing.pillar] || listing.pillar}
                    </span>
                    <span className={`pill-badge ${isStrict ? "pill-red" : "pill-blue"}`}>
                      {isStrict
                        ? `⏰ Okno: ${listing.available_from} – ${listing.available_until}`
                        : "🕒 Elastyczny termin"}
                    </span>
                    {listing.location?.label && (
                      <span className="pill-badge pill-gray">📍 {listing.location.label}</span>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                    {pendingCount > 0 && (
                      <span className="pill-badge pill-amber">
                        {pendingCount} {pendingCount === 1 ? "nowa propozycja" : "nowe propozycje"}
                      </span>
                    )}
                    <span className="pill-badge pill-gray">
                      Łącznie zgłoszeń: {listMatches.length}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: "0 0 6px 0", fontSize: "19px", color: "#0f172a" }}>
                    {listing.title}
                  </h3>
                  <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.55 }}>
                    {listing.description}
                  </p>
                </div>

                <ListingItemsColumns
                  offering={listing.offering}
                  wanting={listing.wanting}
                  offeringTitle="Oferujesz"
                  wantingTitle="Oczekujesz w zamian"
                />

                <div className="my-listing-actions">
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={isBusy}
                      onClick={() => setEditingListing(listing)}
                    >
                      ✏️ Edytuj ogłoszenie
                    </button>

                    {listingStatus === "ACTIVE" ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(listing, "PAUSED")}
                      >
                        ⏸ Wstrzymaj
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(listing, "ACTIVE")}
                      >
                        ▶ Wznów publikację
                      </button>
                    )}

                    {listingStatus !== "CLOSED" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(listing, "CLOSED")}
                      >
                        ✓ Zakończ
                      </button>
                    )}

                    <ConfirmActionButton
                      label="🗑 Usuń"
                      confirmLabel="Potwierdź usunięcie"
                      busyLabel="Usuwanie..."
                      busy={isBusy}
                      onConfirm={() => handleDeleteListing(listing)}
                    />
                  </div>

                  <button
                    type="button"
                    className={`incoming-section-toggle ${isProposalsOpen ? "open" : ""}`}
                    onClick={() =>
                      setOpenProposalsMap((prev) => ({
                        ...prev,
                        [listing.id]: !isProposalsOpen,
                      }))
                    }
                  >
                    {isProposalsOpen
                      ? `Ukryj propozycje (${listMatches.length}) ▲`
                      : `Pokaż propozycje (${listMatches.length}) ▼`}
                  </button>
                </div>

                <CollapseReveal open={isProposalsOpen}>
                  <div className="incoming-section">
                    {listMatches.length === 0 ? (
                      <div className="incoming-empty">
                        Brak otrzymanych propozycji dla tego ogłoszenia. Gdy ktoś zaproponuje
                        wymianę, pojawi się w tym miejscu.
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                        {listMatches.map((match) => {
                          const meta = PROPOSAL_STATUS_META[match.status] || {
                            ownerLabel: match.status,
                            className: "pill-gray",
                            cardClass: "",
                          };
                          const draft = replyDrafts[match.id] || "";
                          const isMatchBusy = matchAction.busyId === match.id;
                          const isBreakdownOpen = Boolean(openBreakdownMap[match.id]);
                          const canActOnProposal =
                            match.status === "PENDING" || match.status === "ACCEPTED";
                          const candidateName = match.candidate_name || "Użytkownik platformy";
                          const sentDate = formatDateTime(match.created_at);

                          return (
                            <div key={match.id} className={`incoming-proposal-card ${meta.cardClass}`}>
                              <div className="panel-card-header" style={{ marginBottom: "10px" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                  <Avatar name={candidateName} size="xs" />
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: "15px", color: "#0f172a" }}>
                                      {candidateName}
                                    </div>
                                    <div style={{ fontSize: "12px", color: "#475569" }}>
                                      ★ {match.candidate_reputation ?? 4.8}
                                      {match.candidate_distance_km != null
                                        ? ` • 📍 ${match.candidate_distance_km} km`
                                        : ""}
                                      {sentDate ? ` • Wysłano: ${sentDate}` : ""}
                                    </div>
                                  </div>
                                </div>

                                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                                  <span className={`pill-badge ${meta.className}`}>
                                    {meta.ownerLabel || meta.label}
                                  </span>
                                  <span className="match-score-pill">{match.match_score} pkt</span>
                                </div>
                              </div>

                              <ProposalDetailsGrid
                                match={match}
                                skillsTitle="Umiejętności kandydata"
                                itemsTitle="Proponowane zasoby"
                                emptySkillsText="Brak automatycznych umiejętności"
                                emptyItemsText="Wymiana w oparciu o umiejętności kandydata"
                              />

                              <ProposalThread
                                match={match}
                                viewerRole="author"
                                sentDate={sentDate}
                                candidateName={candidateName}
                              />

                              {match.score_breakdown && (
                                <div style={{ marginTop: "10px" }}>
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={() =>
                                      setOpenBreakdownMap((prev) => ({
                                        ...prev,
                                        [match.id]: !isBreakdownOpen,
                                      }))
                                    }
                                  >
                                    {isBreakdownOpen
                                      ? "Ukryj rozbicie ▲"
                                      : "Zobacz rozbicie punktacji ▼"}
                                  </button>
                                  <ScoreBreakdown
                                    breakdown={match.score_breakdown}
                                    open={isBreakdownOpen}
                                    skillsLabel="Umiejętności kandydata"
                                  />
                                </div>
                              )}

                              {canActOnProposal && (
                                <ProposalReplyBox
                                  quickReplies={QUICK_AUTHOR_REPLIES}
                                  draft={draft}
                                  onDraftChange={(val) =>
                                    setReplyDrafts((prev) => ({ ...prev, [match.id]: val }))
                                  }
                                  onSend={() => handleRespondToMatch(match, "REPLY")}
                                  placeholder="Napisz odpowiedź do kandydata (opcjonalnie przy decyzji)..."
                                  sendLabel="Wyślij odpowiedź"
                                  busy={isMatchBusy}
                                >
                                  <div className="proposal-decision-row">
                                    {match.status === "PENDING" && (
                                      <>
                                        <button
                                          type="button"
                                          className="btn btn-success btn-sm"
                                          disabled={isMatchBusy}
                                          onClick={() => handleRespondToMatch(match, "ACCEPT")}
                                        >
                                          ✓ Akceptuj propozycję
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-danger btn-sm"
                                          disabled={isMatchBusy}
                                          onClick={() => handleRespondToMatch(match, "REJECT")}
                                        >
                                          ✕ Odrzuć
                                        </button>
                                      </>
                                    )}

                                    {match.status === "ACCEPTED" && (
                                      <>
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-sm"
                                          disabled={isMatchBusy}
                                          onClick={() => handleRespondToMatch(match, "COMPLETE")}
                                        >
                                          ★ Oznacz wymianę jako zakończoną
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-danger btn-sm"
                                          disabled={isMatchBusy}
                                          onClick={() => handleRespondToMatch(match, "REJECT")}
                                        >
                                          Anuluj wymianę
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </ProposalReplyBox>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </CollapseReveal>
              </article>
            );
          })}
        </div>
      )}

      {editingListing && (
        <EditListingModal
          listing={editingListing}
          onClose={() => setEditingListing(null)}
          onSaved={async (updated) => {
            setEditingListing(null);
            listingAction.setNotice(`Zapisano zmiany w ogłoszeniu „${updated.title}”.`);
            if (onDataChanged) await onDataChanged();
          }}
        />
      )}
    </div>
  );
}
