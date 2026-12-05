import { useCallback, useEffect, useMemo, useState } from "react";
import "./styles/app.css";
import ListingCard from "./components/ListingCard";
import CreateListingForm from "./components/CreateListingForm";
import ProfileView from "./components/ProfileView";
import TopNav from "./components/TopNav";
import { authApi, listingsApi, matchesApi } from "./services/api";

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

  const [selectedPillar, setSelectedPillar] = useState("wszystkie");
  const [onlyFarmers, setOnlyFarmers] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [meResult, feedResult] = await Promise.allSettled([
        authApi.getMe(),
        listingsApi.getFeed(),
      ]);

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
    await loadWorkspaceData();
  }

  async function handleAuthSuccess(loggedUser) {
    setUser(loggedUser);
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
          onSelectTab={setActiveTab}
          user={user}
          matchesCount={matches.length}
          onLogout={handleLogout}
        />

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
                filteredListings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} />
                ))
              )}
            </main>
          </>
        )}

        {activeTab === "profile" && (
          <ProfileView
            user={user}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
            onSkillsSaved={loadWorkspaceData}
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
          <section className="panel-card">
            <h2>Moje propozycje wymiany</h2>
            <p className="app-subtitle">W trakcie wdrażania (kolejny commit).</p>
          </section>
        )}
      </div>
    </div>
  );
}
