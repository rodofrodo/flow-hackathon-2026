import { useState } from "react";
import { PILLAR_LABELS, PROPOSAL_STATUS_META } from "../../../config/constants.js";
import ListingItemsColumns from "./ListingItemsColumns.jsx";
import ScoreBreakdown from "./ScoreBreakdown.jsx";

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
  const existingLabel =
    PROPOSAL_STATUS_META[existingProposal?.status]?.shortLabel || "✓ Propozycja wysłana";

  return (
    <article className={`listing-card ${hasBoost ? "sponsored" : ""}`}>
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

      {hasBoost && (
        <div className="listing-boost-bar">
          ⭐ {listing.partner_boost.label} ({listing.partner_boost.sponsor_name} • mnożnik ×
          {listing.partner_boost.point_multiplier})
        </div>
      )}

      <div>
        <h2 style={{ margin: "0 0 6px 0", fontSize: "20px", color: "#0f172a" }}>
          {listing.title}
        </h2>
        <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.55 }}>
          {listing.description}
        </p>
      </div>

      <ListingItemsColumns offering={listing.offering} wanting={listing.wanting} />

      <div className="listing-footer">
        <div>
          👤 <strong>{listing.author?.name}</strong> • ★ {listing.author?.reputation_score} • 📍{" "}
          {listing.author?.distance_km} km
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
                {existingLabel} →
              </button>
            ) : (
              <span className="pill-badge pill-green">{existingLabel}</span>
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

      <ScoreBreakdown
        breakdown={listing.score_breakdown}
        open={showBreakdown}
        skillsLabel="Twoje wbudowane umiejętności"
        showMatchedSkills
      />
    </article>
  );
}
