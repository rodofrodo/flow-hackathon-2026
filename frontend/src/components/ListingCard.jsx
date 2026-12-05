import { useState } from "react";

const PILLAR_LABELS = {
  przedmioty: "Przedmioty",
  uslugi: "Usługi",
  spolecznosc: "Społeczność",
};

export default function ListingCard({
  listing,
  onPropose,
  existingProposal,
  isOwnListing = false,
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const isStrict = listing.availability_mode === "STRICT";
  const hasBoost = listing.partner_boost?.is_sponsored;

  return (
    <article
      style={{
        backgroundColor: "#ffffff",
        border: hasBoost ? "2px solid #f59e0b" : "1px solid #e2e8f0",
        borderRadius: "12px",
        padding: "20px",
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        color: "#0f172a",
      }}
    >
      {/* Górny pasek: tagi + wynik dopasowania */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <span
            style={{
              backgroundColor: "#f1f5f9",
              color: "#334155",
              padding: "4px 10px",
              borderRadius: "999px",
              fontSize: "12px",
              fontWeight: 600,
            }}
          >
            {PILLAR_LABELS[listing.pillar] || listing.pillar}
          </span>

          {listing.author.is_verified_farmer && (
            <span
              style={{
                backgroundColor: "#dcfce7",
                color: "#166534",
                padding: "4px 10px",
                borderRadius: "999px",
                fontSize: "12px",
                fontWeight: 600,
              }}
            >
              🌾 Lokalny rolnik
            </span>
          )}

          <span
            style={{
              backgroundColor: isStrict ? "#fee2e2" : "#e0f2fe",
              color: isStrict ? "#991b1b" : "#075985",
              padding: "4px 10px",
              borderRadius: "999px",
              fontSize: "12px",
              fontWeight: 600,
            }}
          >
            {isStrict
              ? `⏰ STRICT: ${listing.available_from} – ${listing.available_until}`
              : "🕒 FLEXIBLE (elastyczny termin)"}
          </span>
        </div>

        <div
          style={{
            backgroundColor: "#0f172a",
            color: "#ffffff",
            padding: "6px 12px",
            borderRadius: "10px",
            textAlign: "center",
            minWidth: "78px",
          }}
        >
          <div style={{ fontSize: "18px", fontWeight: 700, lineHeight: 1.1 }}>
            {listing.match_score} pkt
          </div>
          <div style={{ fontSize: "10px", color: "#cbd5e1" }}>dopasowanie</div>
        </div>
      </div>

      {/* Etykieta boostu B2B */}
      {hasBoost && (
        <div
          style={{
            backgroundColor: "#fffbeb",
            border: "1px solid #fde68a",
            color: "#92400e",
            padding: "8px 12px",
            borderRadius: "8px",
            fontSize: "13px",
            fontWeight: 600,
          }}
        >
          ⭐ {listing.partner_boost.label} ({listing.partner_boost.sponsor_name} • mnożnik ×
          {listing.partner_boost.point_multiplier})
        </div>
      )}

      {/* Tytuł i opis */}
      <div>
        <h2 style={{ margin: "0 0 6px 0", fontSize: "20px" }}>{listing.title}</h2>
        <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.5 }}>
          {listing.description}
        </p>
      </div>

      {/* Sekcja OFFERING vs WANTING */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "12px",
        }}
      >
        <div
          style={{
            backgroundColor: "#f0fdf4",
            border: "1px solid #bbf7d0",
            borderRadius: "8px",
            padding: "12px",
          }}
        >
          <div
            style={{
              fontSize: "12px",
              fontWeight: 700,
              color: "#166534",
              marginBottom: "8px",
              textTransform: "uppercase",
            }}
          >
            Oferuje (OFFERING)
          </div>
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "14px" }}>
            {listing.offering.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong> — {item.quantity}
              </li>
            ))}
          </ul>
        </div>

        <div
          style={{
            backgroundColor: "#eff6ff",
            border: "1px solid #bfdbfe",
            borderRadius: "8px",
            padding: "12px",
          }}
        >
          <div
            style={{
              fontSize: "12px",
              fontWeight: 700,
              color: "#1e40af",
              marginBottom: "8px",
              textTransform: "uppercase",
            }}
          >
            Oczekuje w zamian (WANTING)
          </div>
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "14px" }}>
            {listing.wanting.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong> — {item.quantity}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Stopka: autor + przycisk rozbicia punktów */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: "1px solid #e2e8f0",
          paddingTop: "12px",
          flexWrap: "wrap",
          gap: "10px",
          fontSize: "13px",
          color: "#475569",
        }}
      >
        <div>
          👤 <strong>{listing.author.name}</strong> • ★ {listing.author.reputation_score} • 📍{" "}
          {listing.author.distance_km} km
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setShowBreakdown((prev) => !prev)}
            style={{
              backgroundColor: "transparent",
              border: "1px solid #cbd5e1",
              borderRadius: "6px",
              padding: "6px 12px",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: 600,
              color: "#0f172a",
            }}
          >
            {showBreakdown ? "Ukryj rozbicie punktów ▲" : "Dlaczego tyle punktów? ▼"}
          </button>

          {isOwnListing ? (
            <span className="pill-badge pill-gray">Twoje ogłoszenie</span>
          ) : existingProposal ? (
            <span className="pill-badge pill-green">
              ✓ Propozycja wysłana ({existingProposal.status})
            </span>
          ) : onPropose ? (
            <button
              type="button"
              onClick={() => onPropose(listing)}
              style={{
                backgroundColor: "#0f172a",
                border: "1px solid #0f172a",
                borderRadius: "6px",
                padding: "6px 12px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: 600,
                color: "#ffffff",
              }}
            >
              Zaproponuj wymianę
            </button>
          ) : null}
        </div>
      </div>

      {/* Rozwijane rozbicie punktów (score_breakdown) */}
      {showBreakdown && listing.score_breakdown && (
        <div
          style={{
            backgroundColor: "#f8fafc",
            border: "1px dashed #cbd5e1",
            borderRadius: "8px",
            padding: "12px",
            fontSize: "13px",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          <div>
            • Punkty za przedmioty: <strong>+{listing.score_breakdown.items_points} pkt</strong>
          </div>
          <div>
            • Twoje wbudowane umiejętności:{" "}
            <strong>+{listing.score_breakdown.passive_skills_points} pkt</strong>
          </div>
          {listing.score_breakdown.sponsor_bonus > 0 && (
            <div>
              • Bonus partnera B2B: <strong>+{listing.score_breakdown.sponsor_bonus} pkt</strong>
            </div>
          )}
          <div>
            • Zgodność czasu / dystansu: <strong>×{listing.score_breakdown.time_factor}</strong> /{" "}
            <strong>×{listing.score_breakdown.geo_factor}</strong>
          </div>
          {listing.score_breakdown.matched_skills?.length > 0 && (
            <div style={{ marginTop: "4px", color: "#166534" }}>
              Dopasowane umiejętności z profilu:{" "}
              <strong>{listing.score_breakdown.matched_skills.join(", ")}</strong>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
