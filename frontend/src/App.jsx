import { useMemo, useState } from "react";
import { mockListings } from "./mockListings";
import ListingCard from "./components/ListingCard";

const PILLARS = [
  { id: "wszystkie", label: "Wszystkie" },
  { id: "przedmioty", label: "Przedmioty" },
  { id: "uslugi", label: "Usługi" },
  { id: "spolecznosc", label: "Społeczność" },
];

export default function App() {
  const [selectedPillar, setSelectedPillar] = useState("wszystkie");
  const [onlyFarmers, setOnlyFarmers] = useState(false);

  const filteredListings = useMemo(() => {
    return mockListings
      .filter((item) => {
        const matchesPillar =
          selectedPillar === "wszystkie" || item.pillar === selectedPillar;
        const matchesFarmer = !onlyFarmers || item.author.is_verified_farmer;
        return matchesPillar && matchesFarmer;
      })
      .sort((a, b) => b.match_score - a.match_score);
  }, [selectedPillar, onlyFarmers]);

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f8fafc",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "24px 16px",
        color: "#0f172a",
      }}
    >
      <div style={{ maxWidth: "860px", margin: "0 auto" }}>
        {/* Nagłówek */}
        <header style={{ marginBottom: "24px" }}>
          <h1 style={{ margin: "0 0 6px 0", fontSize: "28px" }}>
            Lokalna Wymiana & Barter
          </h1>
          <p style={{ margin: 0, color: "#475569", fontSize: "15px" }}>
            Ogłoszenia posortowane według Twojego dopasowania (z uwzględnieniem
            wbudowanych umiejętności).
          </p>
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

        {/* Feed ogłoszeń */}
        <main style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {filteredListings.length === 0 ? (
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
      </div>
    </div>
  );
}
