import { useEffect, useMemo, useState } from "react";
import { mockListings } from "./mockListings";
import ListingCard from "./components/ListingCard";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const PILLARS = [
  { id: "wszystkie", label: "Wszystkie" },
  { id: "przedmioty", label: "Przedmioty" },
  { id: "uslugi", label: "Usługi" },
  { id: "spolecznosc", label: "Społeczność" },
];

const NAV_TABS = [
  { id: "feed", label: "Feed" },
  { id: "create", label: "Dodaj ogłoszenie" },
  { id: "profile", label: "Mój profil" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("feed");
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [usingMock, setUsingMock] = useState(false);

  const [selectedPillar, setSelectedPillar] = useState("wszystkie");
  const [onlyFarmers, setOnlyFarmers] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function fetchFeed() {
      setLoading(true);
      try {
        const res = await fetch(`${API_URL}/api/v1/listings/feed`);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();

        // Obsługa zarówno zwykłej tablicy, jak i obiektu { items: [...] }
        const items = Array.isArray(data) ? data : data.items;
        if (!Array.isArray(items)) {
          throw new Error("Nieprawidłowy format odpowiedzi z API");
        }

        if (isMounted) {
          setListings(items);
          setUsingMock(false);
        }
      } catch (err) {
        console.warn("Backend /api/v1/listings/feed niedostępny — używam mockListings:", err.message);
        if (isMounted) {
          setListings(mockListings);
          setUsingMock(true);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchFeed();
    return () => {
      isMounted = false;
    };
  }, []);

  const filteredListings = useMemo(() => {
    return listings
      .filter((item) => {
        const matchesPillar =
          selectedPillar === "wszystkie" || item.pillar === selectedPillar;
        const matchesFarmer = !onlyFarmers || item.author?.is_verified_farmer;
        return matchesPillar && matchesFarmer;
      })
      .sort((a, b) => (b.match_score ?? 0) - (a.match_score ?? 0));
  }, [listings, selectedPillar, onlyFarmers]);

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f8fafc",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: "#0f172a",
      }}
    >
      {/* Górny pasek nawigacji */}
      <nav
        style={{
          backgroundColor: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
          padding: "12px 16px",
          position: "sticky",
          top: 0,
          zIndex: 10,
        }}
      >
        <div
          style={{
            maxWidth: "860px",
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div style={{ fontWeight: 800, fontSize: "18px" }}>
            Lokalna Wymiana
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "8px",
                    border: "none",
                    backgroundColor: isActive ? "#0f172a" : "#f1f5f9",
                    color: isActive ? "#ffffff" : "#334155",
                    fontWeight: 600,
                    fontSize: "14px",
                    cursor: "pointer",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Główna zawartość */}
      <div style={{ maxWidth: "860px", margin: "0 auto", padding: "24px 16px" }}>
        {activeTab === "feed" && (
          <>
            <header
              style={{
                marginBottom: "20px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div>
                <h1 style={{ margin: "0 0 6px 0", fontSize: "26px" }}>
                  Feed dopasowań
                </h1>
                <p style={{ margin: 0, color: "#475569", fontSize: "14px" }}>
                  Ogłoszenia posortowane według Twojego wyniku dopasowania.
                </p>
              </div>

              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  padding: "4px 10px",
                  borderRadius: "999px",
                  backgroundColor: usingMock ? "#fef3c7" : "#dcfce7",
                  color: usingMock ? "#92400e" : "#166534",
                }}
              >
                {loading
                  ? "Łączenie z API..."
                  : usingMock
                  ? "Tryb demo (mockListings)"
                  : "Połączono z API"}
              </span>
            </header>

            {/* Pasek filtrów */}
            <section
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginBottom: "20px",
                backgroundColor: "#ffffff",
                padding: "12px 16px",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
              }}
            >
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {PILLARS.map((pillar) => {
                  const isActive = selectedPillar === pillar.id;
                  return (
                    <button
                      key={pillar.id}
                      type="button"
                      onClick={() => setSelectedPillar(pillar.id)}
                      style={{
                        padding: "8px 14px",
                        borderRadius: "8px",
                        border: "1px solid",
                        borderColor: isActive ? "#0f172a" : "#cbd5e1",
                        backgroundColor: isActive ? "#0f172a" : "#ffffff",
                        color: isActive ? "#ffffff" : "#334155",
                        fontWeight: 600,
                        fontSize: "14px",
                        cursor: "pointer",
                      }}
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

            {/* Lista ogłoszeń */}
            <main style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {loading ? (
                <div
                  style={{
                    textAlign: "center",
                    padding: "40px 20px",
                    backgroundColor: "#ffffff",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    color: "#64748b",
                  }}
                >
                  Ładowanie ogłoszeń...
                </div>
              ) : filteredListings.length === 0 ? (
                <div
                  style={{
                    textAlign: "center",
                    padding: "40px 20px",
                    backgroundColor: "#ffffff",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    color: "#64748b",
                  }}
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

        {/* Miejsce na formularz Kolegi 1 */}
        {activeTab === "create" && (
          <section
            style={{
              backgroundColor: "#ffffff",
              padding: "32px 20px",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              textAlign: "center",
            }}
          >
            <h2 style={{ margin: "0 0 8px 0" }}>Dodaj ogłoszenie</h2>
            <p style={{ margin: 0, color: "#64748b" }}>
              Miejsce na komponent formularza (POST /api/v1/listings) od Kolegi 1.
            </p>
          </section>
        )}

        {/* Miejsce na profil i umiejętności Kolegi 1 */}
        {activeTab === "profile" && (
          <section
            style={{
              backgroundColor: "#ffffff",
              padding: "32px 20px",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              textAlign: "center",
            }}
          >
            <h2 style={{ margin: "0 0 8px 0" }}>Mój profil i umiejętności</h2>
            <p style={{ margin: 0, color: "#64748b" }}>
              Miejsce na panel rejestracji i wbudowanych umiejętności (GET/PUT
              /api/v1/users/me/skills) od Kolegi 1.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
