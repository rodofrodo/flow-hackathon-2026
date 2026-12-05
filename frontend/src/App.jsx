import { useCallback, useEffect, useMemo, useState } from "react";
import "./styles/app.css";
import CreateListingForm from "./components/CreateListingForm";
import ListingCard from "./components/ListingCard";
import MatchesList from "./components/MatchesList";
import OnboardingWizard from "./components/OnboardingWizard";
import ProfileView from "./components/ProfileView";
import ProposeExchangeModal from "./components/ProposeExchangeModal";
import TopNav from "./components/TopNav";
import { authApi, listingsApi, matchesApi } from "./services/api";
import { getApiMode } from "./services/apiClient";
import { resetMockState } from "./services/mockService";

const PILLARS = [
  { id: "wszystkie", label: "Wszystkie" },
  { id: "przedmioty", label: "Przedmioty" },
  { id: "uslugi", label: "Usługi" },
  { id: "spolecznosc", label: "Społeczność" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("feed");
  const [user, setUser] = useState(null);
  const [listings, setListings] = useState([]);
  const [matches, setMatches] = useState([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState("");
  const [apiMode, setApiMode] = useState(() => getApiMode());

  const [selectedPillar, setSelectedPillar] = useState("wszystkie");
  const [onlyFarmers, setOnlyFarmers] = useState(false);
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
        setFeedError(feedResult.reason?.message || "Nie udało się pobrać feedu ogłoszeń.");
      }

      if (currentUser) {
        const myMatches = await matchesApi.listMatches().catch(() => []);
        setMatches(Array.isArray(myMatches) ? myMatches : []);
      } else {
        setMatches([]);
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
          setFeedError(feedResult.reason?.message || "Nie udało się pobrać feedu ogłoszeń.");
        }

        if (currentUser) {
          const myMatches = await matchesApi.listMatches().catch(() => []);
          if (active) setMatches(Array.isArray(myMatches) ? myMatches : []);
        } else {
          setMatches([]);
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

  const filteredListings = useMemo(() => {
    return listings
      .filter((item) => {
        const matchesPillar =
          selectedPillar === "wszystkie" || item.pillar === selectedPillar;
        const matchesFarmer = !onlyFarmers || item.author?.is_verified_farmer;
        return matchesPillar && matchesFarmer;
      })
      .sort((a, b) => b.match_score - a.match_score);
  }, [listings, selectedPillar, onlyFarmers]);

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="app-header">
          <div>
            <h1 className="app-title">Lokalna Wymiana &amp; Barter</h1>
            <p className="app-subtitle">
              Ogłoszenia posortowane według Twojego dopasowania (z uwzględnieniem wbudowanych
              umiejętności).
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
              setFeedNotice("Profil i umiejętności zapisane! Dopasowania w feedzie zostały przeliczone.");
              await loadWorkspaceData();
              setActiveTab("feed");
            }}
          />
        ) : (
          <div key={activeTab} className="view-transition">
            {activeTab === "feed" && (
              <>
                <section className="top-nav">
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

                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "14px",
                      fontWeight: 600,
                      color: "#166534",
                      cursor: "pointer",
                      userSelect: "none",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={onlyFarmers}
                      onChange={(e) => setOnlyFarmers(e.target.checked)}
                      style={{ width: "16px", height: "16px", cursor: "pointer" }}
                    />
                    🌾 Tylko lokalni rolnicy
                  </label>
                </section>

                {feedNotice && <div className="alert-box alert-success">{feedNotice}</div>}
                {feedError && <div className="alert-box alert-error">{feedError}</div>}

                <main style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {loadingFeed ? (
                    <div className="panel-card">Ładowanie ogłoszeń...</div>
                  ) : filteredListings.length === 0 ? (
                    <div
                      className="panel-card"
                      style={{ textAlign: "center", padding: "40px 20px", color: "#64748b" }}
                    >
                      Brak ogłoszeń spełniających wybrane filtry.
                    </div>
                  ) : (
                    filteredListings.map((listing) => {
                      const existingProposal = matches.find((m) => m.listing_id === listing.id);
                      const isOwnListing = Boolean(user && listing.author?.id === user.id);
                      return (
                        <ListingCard
                          key={listing.id}
                          listing={listing}
                          isOwnListing={isOwnListing}
                          existingProposal={existingProposal}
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

            {activeTab === "create" && (
              <CreateListingForm
                user={user}
                onRequireAuth={() => setActiveTab("profile")}
                onListingCreated={async () => {
                  await loadWorkspaceData();
                  setActiveTab("feed");
                }}
              />
            )}

            {activeTab === "matches" && (
              <MatchesList
                user={user}
                matches={matches}
                onGoToFeed={() => setActiveTab("feed")}
                onRequireAuth={() => setActiveTab("profile")}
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
                `Wysłano propozycję wymiany dla „${created.listing_title}” (wynik: ${created.match_score} pkt).`,
              );
              await loadWorkspaceData();
            }}
          />
        )}
      </div>
    </div>
  );
}
