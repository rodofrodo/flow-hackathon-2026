import { useMemo, useState } from "react";
import { PILLARS, TIME_FILTERS } from "../../config/constants.js";
import { EmptyStateCard } from "../../shared/ui/index.js";
import { listingsApi } from "../../services/api/index.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import ListingCard from "./components/ListingCard.jsx";

export default function FeedView({
  feedNotice,
  onClearNotice,
  onNavigateTab,
  onOpenProposalModal,
}) {
  const { user, activeSkills, listings, matches, loadingFeed, feedError, refreshWorkspace } =
    useWorkspace();
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState("");

  const [selectedPillar, setSelectedPillar] = useState("wszystkie");
  const [timeFilter, setTimeFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const hasActiveFilters =
    selectedPillar !== "wszystkie" || timeFilter !== "ALL" || searchQuery.trim() !== "";

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings
      .filter((item) => {
        const matchesPillar =
          selectedPillar === "wszystkie" || item.pillar === selectedPillar;
        const matchesTime = timeFilter === "ALL" || item.availability_mode === timeFilter;
        const matchesQuery =
          !q ||
          item.title?.toLowerCase().includes(q) ||
          item.description?.toLowerCase().includes(q) ||
          (item.offering || []).some((entry) => entry.name?.toLowerCase().includes(q)) ||
          (item.wanting || []).some((entry) => entry.name?.toLowerCase().includes(q));
        return matchesPillar && matchesTime && matchesQuery;
      })
      .sort((a, b) => b.match_score - a.match_score);
  }, [listings, selectedPillar, timeFilter, searchQuery]);

  async function handleDelete(listing) {
    onClearNotice();
    setDeleteError("");
    setDeletingId(listing.id);
    try {
      await listingsApi.deleteListing(listing.id);
      await refreshWorkspace();
    } catch (err) {
      setDeleteError(err.message || "Nie udało się usunąć ogłoszenia.");
    } finally {
      setDeletingId(null);
    }
  }

  function clearFilters() {
    setSelectedPillar("wszystkie");
    setTimeFilter("ALL");
    setSearchQuery("");
  }

  return (
    <>
      <section className="feed-skills-strip">
        {!user ? (
          <>
            <span className="text-sm text-secondary">
              ⚡ Zaloguj się i dodaj swoje umiejętności, aby automatycznie podbijać wynik
              dopasowania.
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigateTab("profile")}
            >
              Zaloguj / Załóż konto
            </button>
          </>
        ) : activeSkills.length > 0 ? (
          <>
            <div className="feed-skills-strip-list">
              <span className="text-sm text-success-bold">⚡ Aktywne w tle:</span>
              {activeSkills.map((skill) => (
                <span key={skill.catalog_item_id} className="pill-badge pill-green">
                  {skill.name} · {skill.proficiency_level}/5
                </span>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onNavigateTab("profile")}
            >
              Edytuj
            </button>
          </>
        ) : (
          <>
            <span className="text-sm text-secondary">
              ⚡ Nie masz jeszcze aktywnych umiejętności — dodaj je, aby zwiększyć swój wynik w
              ogłoszeniach.
            </span>
            <button
              type="button"
              className="btn btn-success btn-sm"
              onClick={() => onNavigateTab("profile")}
            >
              + Dodaj umiejętności
            </button>
          </>
        )}
      </section>

      <section className="feed-toolbar">
        <div className="feed-toolbar-row">
          <div className="flex-row">
            {PILLARS.map((pillar) => (
              <button
                key={pillar.id}
                type="button"
                onClick={() => setSelectedPillar(pillar.id)}
                className={`nav-tab ${selectedPillar === pillar.id ? "active" : ""}`}
              >
                {pillar.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            className="auth-input flex-grow-md"
            style={{ maxWidth: "300px", height: "38px" }}
            placeholder="Szukaj po tytule lub zasobie..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="feed-toolbar-row">
          <div className="flex-row-sm">
            {TIME_FILTERS.map((tf) => (
              <button
                key={tf.id}
                type="button"
                className={`btn btn-sm ${timeFilter === tf.id ? "btn-primary" : ""}`}
                onClick={() => setTimeFilter(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <span className="pill-badge pill-gray">
            Ogłoszenia: {filteredListings.length} z {listings.length}
          </span>
        </div>
      </section>

      {feedNotice && <div className="alert-box alert-success">{feedNotice}</div>}
      {feedError && <div className="alert-box alert-error">{feedError}</div>}

      {deleteError && <div className="alert-box alert-error">{deleteError}</div>}

      <main className="stack-lg">
        {loadingFeed ? (
          <div className="profile-card">Ładowanie ogłoszeń...</div>
        ) : filteredListings.length === 0 ? (
          <EmptyStateCard
            compact
            description="Brak ogłoszeń spełniających wybrane filtry."
            actionLabel={hasActiveFilters ? "Wyczyść filtry" : undefined}
            onAction={clearFilters}
            variant="secondary"
          />
        ) : (
          filteredListings.map((listing) => {
            const existingProposal = matches.find(
              (m) =>
                m.listing_id === listing.id &&
                (m.status === "PENDING" || m.status === "ACCEPTED" || m.status === "COMPLETED"),
            );
            const isOwnListing = Boolean(user && listing.author?.id === user.id);
            return (
              <ListingCard
                key={listing.id}
                listing={listing}
                isOwnListing={isOwnListing}
                existingProposal={existingProposal}
                onDelete={handleDelete}
                deleting={deletingId === listing.id}
                onManageListing={() => onNavigateTab("my-listings")}
                onOpenProposal={() => onNavigateTab("matches")}
                onPropose={(target) => {
                  onClearNotice();
                  onOpenProposalModal(target);
                }}
              />
            );
          })
        )}
      </main>
    </>
  );
}