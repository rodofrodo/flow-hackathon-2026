import { useCallback, useEffect, useMemo, useState } from "react";
import "./styles/app.css";
import CreateListingForm from "./components/CreateListingForm";
import ListingCard from "./components/ListingCard";
import MatchesList from "./components/MatchesList";
import MyListingsView from "./components/MyListingsView";
import OnboardingWizard from "./components/OnboardingWizard";
import ProfileView from "./components/ProfileView";
import ProposeExchangeModal from "./components/ProposeExchangeModal";
import TopNav from "./components/TopNav";
import { authApi, listingsApi, matchesApi, skillsApi } from "./services/api";
import { getApiMode } from "./services/apiClient";
import { resetMockState } from "./services/mockService";

const PILLARS = [
  { id: "wszystkie", label: "Wszystkie" },
  { id: "przedmioty", label: "Przedmioty" },
  { id: "uslugi", label: "Usługi" },
  { id: "spolecznosc", label: "Społeczność" },
];

const TIME_FILTERS = [
  { id: "ALL", label: "Wszystkie terminy" },
  { id: "FLEXIBLE", label: "Elastyczny termin" },
  { id: "STRICT", label: "Okno czasowe" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("feed");
  const [user, setUser] = useState(null);
  const [userSkills, setUserSkills] = useState([]);
  const [listings, setListings] = useState([]);
  const [myListings, setMyListings] = useState([]);
  const [matches, setMatches] = useState([]);
  const [incomingMatches, setIncomingMatches] = useState([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState("");
  const [apiMode, setApiMode] = useState(() => getApiMode());

  const [selectedPillar, setSelectedPillar] = useState("wszystkie");
  const [timeFilter, setTimeFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [proposalTarget, setProposalTarget] = useState(null);
  const [feedNotice, setFeedNotice] = useState("");
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [workspaceVersion, setWorkspaceVersion] = useState(0);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [meResult, feedResult] = await Promise.allSettled([
        authApi.getMe(),
        listingsApi.getFeed(),
      ]);

      setApiMode(getApiMode());

      const currentUser = meResult.status === "fulfilled" ? meResult.value : null;
      setUser(currentUser);

      if (feedResult.status === "fulfilled") {
        setListings(Array.isArray(feedResult.value) ? feedResult.value : []);
        setFeedError("");
      } else {
        setFeedError(feedResult.reason?.message || "Nie udało się pobrać listy ogłoszeń.");
      }

      if (currentUser) {
        const [myMatches, mySkills, ownListings, receivedMatches] = await Promise.all([
          matchesApi.listMatches().catch(() => []),
          skillsApi.getMySkills().catch(() => []),
          listingsApi.getMyListings().catch(() => []),
          matchesApi.listIncomingMatches().catch(() => []),
        ]);
        setMatches(Array.isArray(myMatches) ? myMatches : []);
        setUserSkills(Array.isArray(mySkills) ? mySkills : []);
        setMyListings(Array.isArray(ownListings) ? ownListings : []);
        setIncomingMatches(Array.isArray(receivedMatches) ? receivedMatches : []);
      } else {
        setMatches([]);
        setUserSkills([]);
        setMyListings([]);
        setIncomingMatches([]);
      }
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([authApi.getMe(), listingsApi.getFeed()]).then(
      async ([meResult, feedResult]) => {
        if (!active) return;
        setApiMode(getApiMode());

        const currentUser = meResult.status === "fulfilled" ? meResult.value : null;
        setUser(currentUser);

        if (feedResult.status === "fulfilled") {
          setListings(Array.isArray(feedResult.value) ? feedResult.value : []);
          setFeedError("");
        } else {
          setFeedError(feedResult.reason?.message || "Nie udało się pobrać listy ogłoszeń.");
        }

        if (currentUser) {
          const [myMatches, mySkills, ownListings, receivedMatches] = await Promise.all([
            matchesApi.listMatches().catch(() => []),
            skillsApi.getMySkills().catch(() => []),
            listingsApi.getMyListings().catch(() => []),
            matchesApi.listIncomingMatches().catch(() => []),
          ]);
          if (active) {
            setMatches(Array.isArray(myMatches) ? myMatches : []);
            setUserSkills(Array.isArray(mySkills) ? mySkills : []);
            setMyListings(Array.isArray(ownListings) ? ownListings : []);
            setIncomingMatches(Array.isArray(receivedMatches) ? receivedMatches : []);
          }
        } else {
          setMatches([]);
          setUserSkills([]);
          setMyListings([]);
          setIncomingMatches([]);
        }
        if (active) setLoadingFeed(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await authApi.logout().catch(() => null);
    setUser(null);
    setMatches([]);
    setUserSkills([]);
    setMyListings([]);
    setIncomingMatches([]);
    setShowOnboarding(false);
    await loadWorkspaceData();
  }

  async function handleAuthSuccess(loggedUser, meta = {}) {
    setUser(loggedUser);
    if (meta.isNewUser) {
      setShowOnboarding(true);
    }
    await loadWorkspaceData();
  }

  function handleProfileUpdated(updatedUser) {
    setUser(updatedUser);
  }

  async function handleResetDemo() {
    resetMockState();
    setProposalTarget(null);
    setShowOnboarding(false);
    setWorkspaceVersion((prev) => prev + 1);
    setFeedNotice("Przywrócono domyślne dane demonstracyjne.");
    await loadWorkspaceData();
  }

  function handleClearFeedFilters() {
    setSelectedPillar("wszystkie");
    setTimeFilter("ALL");
    setSearchQuery("");
  }

  const activeSkills = useMemo(
    () => userSkills.filter((skill) => skill.is_active !== false),
    [userSkills],
  );

  const incomingPendingCount = useMemo(
    () => incomingMatches.filter((m) => m.status === "PENDING").length,
    [incomingMatches],
  );

  const acceptedSentCount = useMemo(
    () => matches.filter((m) => m.status === "ACCEPTED").length,
    [matches],
  );

  const hasActiveFilters =
    selectedPillar !== "wszystkie" ||
    timeFilter !== "ALL" ||
    searchQuery.trim() !== "";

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

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="app-header">
          <div>
            <h1 className="app-title">Lokalna Wymiana &amp; Barter</h1>
            <p className="app-subtitle">
              Ogłoszenia posortowane według Twojego dopasowania z uwzględnieniem wbudowanych
              umiejętności.
            </p>
          </div>
        </header>

        <TopNav
          activeTab={activeTab}
          onSelectTab={(tabId) => {
            setShowOnboarding(false);
            setActiveTab(tabId);
          }}
          user={user}
          matchesCount={matches.length}
          acceptedSentCount={acceptedSentCount}
          myListingsCount={myListings.length}
          incomingPendingCount={incomingPendingCount}
          onLogout={handleLogout}
          apiMode={apiMode}
          onResetDemo={handleResetDemo}
        />

        {showOnboarding && user ? (
          <OnboardingWizard
            user={user}
            onSkip={() => {
              setShowOnboarding(false);
              setActiveTab("feed");
            }}
            onComplete={async (updatedUser) => {
              setUser(updatedUser);
              setShowOnboarding(false);
              setFeedNotice(
                "Profil i umiejętności zapisane! Dopasowania ogłoszeń zostały przeliczone.",
              );
              await loadWorkspaceData();
              setActiveTab("feed");
            }}
          />
        ) : (
          <div key={activeTab} className="view-transition">
            {activeTab === "feed" && (
              <>
                {/* Pasek aktywnych umiejętności działających w tle */}
                <section className="feed-skills-strip">
                  {!user ? (
                    <>
                      <span style={{ fontSize: "13px", color: "#334155" }}>
                        ⚡ Zaloguj się i dodaj swoje umiejętności, aby automatycznie podbijać wynik
                        dopasowania.
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setActiveTab("profile")}
                      >
                        Zaloguj / Załóż konto
                      </button>
                    </>
                  ) : activeSkills.length > 0 ? (
                    <>
                      <div className="feed-skills-strip-list">
                        <span style={{ fontSize: "13px", fontWeight: 700, color: "#166534" }}>
                          ⚡ Aktywne w tle:
                        </span>
                        {activeSkills.map((skill) => (
                          <span key={skill.catalog_item_id} className="pill-badge pill-green">
                            {skill.name} · {skill.proficiency_level}/5
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setActiveTab("profile")}
                      >
                        Edytuj
                      </button>
                    </>
                  ) : (
                    <>
                      <span style={{ fontSize: "13px", color: "#334155" }}>
                        ⚡ Nie masz jeszcze aktywnych umiejętności — dodaj je, aby zwiększyć swój
                        wynik w ogłoszeniach.
                      </span>
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        onClick={() => setActiveTab("profile")}
                      >
                        + Dodaj umiejętności
                      </button>
                    </>
                  )}
                </section>

                {/* Nowoczesny pasek filtrów i wyszukiwania */}
                <section className="feed-toolbar">
                  <div className="feed-toolbar-row">
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {PILLARS.map((pillar) => {
                        const isActive = selectedPillar === pillar.id;
                        return (
                          <button
                            key={pillar.id}
                            type="button"
                            onClick={() => setSelectedPillar(pillar.id)}
                            className={`nav-tab ${isActive ? "active" : ""}`}
                          >
                            {pillar.label}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      className="auth-input"
                      style={{ flex: "1 1 220px", maxWidth: "300px", height: "38px" }}
                      placeholder="Szukaj po tytule lub zasobie..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  <div className="feed-toolbar-row">
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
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

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "14px",
                        flexWrap: "wrap",
                      }}
                    >
                      <span className="pill-badge pill-gray">
                        Ogłoszenia: {filteredListings.length} z {listings.length}
                      </span>
                    </div>
                  </div>
                </section>

                {feedNotice && <div className="alert-box alert-success">{feedNotice}</div>}
                {feedError && <div className="alert-box alert-error">{feedError}</div>}

                <main style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {loadingFeed ? (
                    <div className="profile-card">Ładowanie ogłoszeń...</div>
                  ) : filteredListings.length === 0 ? (
                    <div
                      className="profile-card"
                      style={{ textAlign: "center", padding: "40px 20px", color: "#64748b" }}
                    >
                      <p style={{ margin: "0 0 12px 0" }}>
                        Brak ogłoszeń spełniających wybrane filtry.
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={handleClearFeedFilters}
                        >
                          Wyczyść filtry
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredListings.map((listing) => {
                      const existingProposal = matches.find(
                        (m) =>
                          m.listing_id === listing.id &&
                          (m.status === "PENDING" ||
                            m.status === "ACCEPTED" ||
                            m.status === "COMPLETED"),
                      );
                      const isOwnListing = Boolean(user && listing.author?.id === user.id);
                      return (
                        <ListingCard
                          key={listing.id}
                          listing={listing}
                          isOwnListing={isOwnListing}
                          existingProposal={existingProposal}
                          onManageListing={() => setActiveTab("my-listings")}
                          onOpenProposal={() => setActiveTab("matches")}
                          onPropose={(target) => {
                            setFeedNotice("");
                            setProposalTarget(target);
                          }}
                        />
                      );
                    })
                  )}
                </main>
              </>
            )}

            {activeTab === "profile" && (
              <ProfileView
                key={`${user?.id || "guest"}-${workspaceVersion}`}
                user={user}
                onAuthSuccess={handleAuthSuccess}
                onLogout={handleLogout}
                onSkillsSaved={loadWorkspaceData}
                onProfileUpdated={handleProfileUpdated}
                onStartTutorial={() => setShowOnboarding(true)}
              />
            )}

            {activeTab === "my-listings" && (
              <MyListingsView
                user={user}
                myListings={myListings}
                incomingMatches={incomingMatches}
                onRequireAuth={() => setActiveTab("profile")}
                onGoToCreate={() => setActiveTab("create")}
                onDataChanged={loadWorkspaceData}
              />
            )}

            {activeTab === "create" && (
              <CreateListingForm
                user={user}
                onRequireAuth={() => setActiveTab("profile")}
                onListingCreated={async () => {
                  await loadWorkspaceData();
                  setActiveTab("my-listings");
                }}
              />
            )}

            {activeTab === "matches" && (
              <MatchesList
                user={user}
                matches={matches}
                listings={listings}
                onGoToFeed={() => setActiveTab("feed")}
                onRequireAuth={() => setActiveTab("profile")}
                onDataChanged={loadWorkspaceData}
                onReproposeListing={(targetListing) => setProposalTarget(targetListing)}
              />
            )}
          </div>
        )}

        {proposalTarget && (
          <ProposeExchangeModal
            listing={proposalTarget}
            user={user}
            onClose={() => setProposalTarget(null)}
            onRequireAuth={() => {
              setProposalTarget(null);
              setActiveTab("profile");
            }}
            onGoToSkills={() => {
              setProposalTarget(null);
              setActiveTab("profile");
            }}
            onProposalSent={async (created) => {
              setProposalTarget(null);
              setFeedNotice(
                `Wysłano propozycję wymiany dla „${created.listing_title}” (wynik: ${created.match_score} pkt). Możesz nią zarządzać w zakładce „Wysłane propozycje”.`,
              );
              await loadWorkspaceData();
            }}
          />
        )}
      </div>
    </div>
  );
}
