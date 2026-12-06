import { useEffect, useMemo, useState } from "react";
import { AuthRequiredCard, EmptyStateCard } from "../../shared/ui/index.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import ProposeExchangeModal from "./ProposeExchangeModal.jsx";
import ProposalDetailPane from "./components/ProposalDetailPane.jsx";
import ProposalGridCard from "./components/ProposalGridCard.jsx";
import { getProposalLastActivityTs } from "./proposalNotifications.js";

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
  const {
    incomingProposals,
    sentProposals,
    proposalsLoading,
    unreadProposalIds,
    unreadIncomingCount,
    unreadSentCount,
    unreadProposalsCount,
    refreshProposals,
    updateProposalInStore,
    markProposalSeen,
  } = useWorkspace();

  const [internalBox, setInternalBox] = useState(controlledBox || "all");
  const activeBox = controlledBox ?? internalBox;
  const setActiveBox = onBoxChange ?? setInternalBox;
  const [selectedProposalId, setSelectedProposalId] = useState(null);
  const [editingProposal, setEditingProposal] = useState(null);
  const [error, setError] = useState("");
  const [manualLoading, setManualLoading] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    refreshProposals({ silent: true }).then((res) => {
      if (res?.error) setError(res.error);
    });
  }, [user?.id, refreshProposals]);

  async function handleRefreshProposals() {
    setError("");
    setManualLoading(true);
    try {
      const res = await refreshProposals({ silent: true });
      if (res?.error) setError(res.error);
    } finally {
      setManualLoading(false);
    }
  }

  const allEntries = useMemo(() => {
    const byId = new Map();
    for (const p of incomingProposals) {
      byId.set(p.id, { proposal: p, direction: "incoming" });
    }
    for (const p of sentProposals) {
      if (!byId.has(p.id)) {
        byId.set(p.id, { proposal: p, direction: "sent" });
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => getProposalLastActivityTs(b.proposal) - getProposalLastActivityTs(a.proposal),
    );
  }, [incomingProposals, sentProposals]);

  const incomingEntries = useMemo(
    () =>
      incomingProposals
        .map((p) => ({ proposal: p, direction: "incoming" }))
        .sort(
          (a, b) => getProposalLastActivityTs(b.proposal) - getProposalLastActivityTs(a.proposal),
        ),
    [incomingProposals],
  );

  const sentEntries = useMemo(
    () =>
      sentProposals
        .map((p) => ({ proposal: p, direction: "sent" }))
        .sort(
          (a, b) => getProposalLastActivityTs(b.proposal) - getProposalLastActivityTs(a.proposal),
        ),
    [sentProposals],
  );

  if (!user) {
    return (
      <AuthRequiredCard
        title="Propozycje wymiany i negocjacje"
        description="Zaloguj się, aby przeglądać otrzymane i wysłane propozycje wymiany, rozmawiać z kontrahentami oraz potwierdzać realizację transakcji."
        onAction={onRequireAuth}
      />
    );
  }

  const selectedEntry =
    selectedProposalId != null
      ? allEntries.find((entry) => entry.proposal.id === selectedProposalId) || null
      : null;

  if (selectedEntry) {
    return (
      <>
        <ProposalDetailPane
          proposal={selectedEntry.proposal}
          direction={selectedEntry.direction}
          currentUser={user}
          onBack={() => setSelectedProposalId(null)}
          onOpenAuthor={onOpenAuthor}
          onProposalUpdated={updateProposalInStore}
          onEditProposal={setEditingProposal}
          onTrustChanged={onTrustChanged}
          onMarkSeen={markProposalSeen}
        />

        {editingProposal && (
          <ProposeExchangeModal
            existingProposal={editingProposal}
            myListings={myListings}
            myCapabilities={myCapabilities}
            onClose={() => setEditingProposal(null)}
            onSuccess={(updated) => {
              updateProposalInStore(updated);
              setEditingProposal(null);
            }}
          />
        )}
      </>
    );
  }

  const visibleEntries =
    activeBox === "incoming" ? incomingEntries : activeBox === "sent" ? sentEntries : allEntries;
  const isLoading = proposalsLoading || manualLoading;

  const filterTabs = [
    { key: "all", label: `Wszystkie (${allEntries.length})`, hasUnread: unreadProposalsCount > 0 },
    {
      key: "incoming",
      label: `Otrzymane (${incomingEntries.length})`,
      hasUnread: unreadIncomingCount > 0,
    },
    { key: "sent", label: `Wysłane (${sentEntries.length})`, hasUnread: unreadSentCount > 0 },
  ];

  return (
    <div className="prop-shell">
      <div className="prop-topbar">
        <div className="prop-topbar-heading">
          <h1 className="prop-page-title">Propozycje wymiany</h1>
          <div className="lf-segmented prop-filter-segmented" role="tablist" aria-label="Filtr propozycji">
            {filterTabs.map((tab) => {
              const active = activeBox === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`lf-segmented-btn prop-filter-btn ${active ? "active" : ""}`}
                  onClick={() => setActiveBox(tab.key)}
                >
                  <span>{tab.label}</span>
                  {tab.hasUnread && (
                    <span className="prop-unread-dot prop-unread-dot-sm" aria-label="Nowe aktywności" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-sm"
          disabled={isLoading}
          onClick={handleRefreshProposals}
        >
          {isLoading ? "Odświeżanie..." : "Odśwież"}
        </button>
      </div>

      {error && (
        <div className="alert-box alert-error mb-0" role="alert">
          {error}
        </div>
      )}

      {isLoading && visibleEntries.length === 0 ? (
        <div className="profile-card">Ładowanie propozycji wymiany...</div>
      ) : visibleEntries.length === 0 ? (
        <EmptyStateCard
          compact
          title={
            activeBox === "incoming"
              ? "Brak otrzymanych propozycji"
              : activeBox === "sent"
                ? "Brak wysłanych propozycji"
                : "Brak propozycji wymiany"
          }
          description={
            activeBox === "incoming"
              ? "Gdy inne warsztaty lub kierowcy złożą propozycję do Twoich ogłoszeń, pojawią się tutaj."
              : "Przejdź do listy ogłoszeń i kliknij „Złóż propozycję wymiany”, aby rozpocząć ustalenia."
          }
        />
      ) : (
        <div className="prop-grid">
          {visibleEntries.map(({ proposal, direction }) => (
            <ProposalGridCard
              key={proposal.id}
              proposal={proposal}
              direction={direction}
              currentUserId={user.id}
              isUnread={unreadProposalIds.has(proposal.id)}
              onSelect={(item) => {
                markProposalSeen(item);
                setSelectedProposalId(item.id);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
