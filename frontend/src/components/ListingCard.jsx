import { useState } from "react";

const PILLAR_LABELS = {
  przedmioty: "Przedmioty",
  uslugi: "Usługi",
  spolecznosc: "Społeczność",
};

const PROPOSAL_STATUS_LABELS = {
  PENDING: "✓ Propozycja wysłana",
  ACCEPTED: "✓ Zaakceptowana",
  COMPLETED: "✓ Wymiana zakończona",
};

export default function ListingCard({
  listing,
  onPropose,
  onManageListing,
  onOpenProposal,
  existingProposal,
  isOwnListing = false,
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const isStrict = listing.availability_mode === "STRICT";
  const hasBoost = listing.partner_boost?.is_sponsored;

  return (
    <article className={`listing-card ${hasBoost ? "sponsored" : ""}`}>
      {/* Górny pasek: tagi + wynik dopasowania */}
      <div className="listing-card-top">
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <span className="pill-badge pill-gray">
            {PILLAR_LABELS[listing.pillar] || listing.pillar}
          </span>

          <span className={`pill-badge ${isStrict ? "pill-red" : "pill-blue"}`}>
            {isStrict
              ? `⏰ Okno: ${listing.available_from} – ${listing.available_until}`
              : "🕒 Elastyczny termin"}
          </span>
        </div>

        <div className="listing-score-box">
          <div style={{ fontSize: "18px", fontWeight: 700, lineHeight: 1.1 }}>
            {listing.match_score} pkt
          </div>
          <div style={{ fontSize: "10px", color: "#cbd5e1" }}>dopasowanie</div>
        </div>
      </div>

      {/* Etykieta wsparcia partnera */}
      {hasBoost && (
        <div className="listing-boost-bar">
          ⭐ {listing.partner_boost.label} ({listing.partner_boost.sponsor_name} • mnożnik ×
          {listing.partner_boost.point_multiplier})
        </div>
      )}

      {/* Tytuł i opis */}
      <div>
        <h2 style={{ margin: "0 0 6px 0", fontSize: "20px", color: "#0f172a" }}>
          {listing.title}
        </h2>
        <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.55 }}>
          {listing.description}
        </p>
      </div>

      {/* Sekcja Oferuje vs Oczekuje w zamian */}
      <div className="listing-columns">
        <div className="listing-col-box offering">
          <div className="listing-col-title">Oferuje</div>
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "14px", color: "#0f172a" }}>
            {(listing.offering || []).map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong> — {item.quantity}
              </li>
            ))}
          </ul>
        </div>

        <div className="listing-col-box wanting">
          <div className="listing-col-title">Oczekuje w zamian</div>
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "14px", color: "#0f172a" }}>
            {(listing.wanting || []).map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong> — {item.quantity}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Stopka: autor + akcje */}
      <div className="listing-footer">
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <span>
            👤 <strong>{listing.author?.name}</strong>
          </span>
          <span className="level-badge level-badge-sm">Lvl {listing.author?.level ?? 1}</span>
          <span>
            • ★ {listing.author?.reputation_score} • 📍 {listing.author?.distance_km} km
          </span>
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowBreakdown((prev) => !prev)}
          >
            {showBreakdown ? "Ukryj punktację ▲" : "Dlaczego tyle punktów? ▼"}
          </button>

          {isOwnListing ? (
            onManageListing ? (
              <button type="button" className="btn btn-sm" onClick={onManageListing}>
                Zarządzaj ogłoszeniem →
              </button>
            ) : (
              <span className="pill-badge pill-gray">Twoje ogłoszenie</span>
            )
          ) : existingProposal ? (
            onOpenProposal ? (
              <button
                type="button"
                className={`btn btn-sm ${
                  existingProposal.status === "ACCEPTED" ? "btn-success" : ""
                }`}
                onClick={() => onOpenProposal(existingProposal)}
              >
                {PROPOSAL_STATUS_LABELS[existingProposal.status] || "✓ Propozycja wysłana"} →
              </button>
            ) : (
              <span className="pill-badge pill-green">
                {PROPOSAL_STATUS_LABELS[existingProposal.status] || "✓ Propozycja wysłana"}
              </span>
            )
          ) : onPropose ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onPropose(listing)}
            >
              Zaproponuj wymianę
            </button>
          ) : null}
        </div>
      </div>

      {/* Płynnie rozwijane rozbicie punktów */}
      {listing.score_breakdown && (
        <div className={`collapse-reveal ${showBreakdown ? "open" : ""}`}>
          <div className="collapse-reveal-inner">
            <div className="match-breakdown-box">
              <div>
                • Punkty za zasoby: <strong>+{listing.score_breakdown.items_points} pkt</strong>
              </div>
              <div>
                • Twoje wbudowane umiejętności:{" "}
                <strong>+{listing.score_breakdown.passive_skills_points} pkt</strong>
              </div>
              {listing.score_breakdown.sponsor_bonus > 0 && (
                <div>
                  • Bonus partnera:{" "}
                  <strong>+{listing.score_breakdown.sponsor_bonus} pkt</strong>
                </div>
              )}
              <div>
                • Zgodność terminu i odległości:{" "}
                <strong>×{listing.score_breakdown.time_factor}</strong> /{" "}
                <strong>×{listing.score_breakdown.geo_factor}</strong>
              </div>
              {listing.score_breakdown.matched_skills?.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                  <span style={{ color: "#166534", fontWeight: 600, alignSelf: "center" }}>
                    Dopasowane umiejętności:
                  </span>
                  {listing.score_breakdown.matched_skills.map((skillLabel) => (
                    <span key={skillLabel} className="pill-badge pill-green">
                      ✓ {skillLabel}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
