import { useEffect, useState } from "react";
import {
  ACCOUNT_TYPE_SHORT_LABELS,
  CHECKLIST_FIELD_LABELS,
  DEFAULT_TRUST_SCORE,
  FULFILLMENT_MODE_LABELS,
  LISTING_TYPE_LABELS,
  OEM_REF_TYPE_LABELS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  SETTLEMENT_MODE_LABELS,
} from "../../config/constants.js";
import { useEscapeKey } from "../../shared/hooks/index.js";
import { formatDateTime, formatGroszeToPln } from "../../shared/utils/index.js";
import MatchScorePanel from "./components/MatchScorePanel.jsx";
import {
  formatWantLabel,
  getAuthorDisplayName,
  getListingStatusMeta,
  getMediaAssetUrl,
} from "./listingHelpers.js";

function formatChecklistValue(val) {
  if (val === true) return "Tak";
  if (val === false) return "Nie";
  if (val === null || val === undefined) return "Nie podano";
  return String(val);
}

export default function ListingDetailView({
  listing,
  myListings = [],
  currentUserId = null,
  onBack,
  onOpenAuthor,
  onPropose,
  onManageListing,
}) {
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  useEscapeKey(onBack);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [listing.id]);

  const media = listing.media || [];
  const activeAsset = media[activeImageIdx] || media[0] || null;
  const author = listing.author || {};
  const isBusiness = author.account_type === "BUSINESS";
  const isVerifiedBiz = author.verification_status === "BUSINESS_VERIFIED";
  const isOwnListing = currentUserId !== null && currentUserId === listing.author_id;
  const statusMeta = getListingStatusMeta(listing.status);

  return (
    <article className="profile-card stack-lg">
      <div className="detail-page-topbar">
        <button type="button" className="btn btn-sm" onClick={onBack}>
          ← Wróć do listy
        </button>
        <span className="text-xs text-muted">
          Dodano: {formatDateTime(listing.created_at)}
        </span>
      </div>

      <div className="stack-sm">
        <div className="flex-row">
          <span className={`pill-badge ${isBusiness ? "pill-blue" : "pill-gray"}`}>
            {ACCOUNT_TYPE_SHORT_LABELS[author.account_type] || author.account_type}
          </span>
          {isVerifiedBiz && <span className="pill-badge pill-green">✓ Zweryfikowany NIP</span>}
          <span className={`pill-badge ${statusMeta.className}`}>{statusMeta.label}</span>
          <span className="pill-badge pill-amber">
            {PART_CONDITION_LABELS[listing.condition] || listing.condition}
          </span>
          <span className="pill-badge pill-blue">
            Wartość: {formatGroszeToPln(listing.estimated_value_grosze)}
          </span>
          {listing.max_cash_adjustment_grosze != null && (
            <span className="pill-badge pill-gray">
              Maks. dopłata: {formatGroszeToPln(listing.max_cash_adjustment_grosze)}
            </span>
          )}
        </div>

        <h2 className="detail-page-title">{listing.title}</h2>
        <p className="app-subtitle">
          {LISTING_TYPE_LABELS[listing.listing_type] || listing.listing_type} •{" "}
          {PART_CATEGORY_LABELS[listing.part_category] || listing.part_category}
        </p>
      </div>

      {media.length > 0 && activeAsset ? (
        <div className="detail-gallery">
          <img
            src={getMediaAssetUrl(activeAsset)}
            alt={listing.title}
            className="detail-gallery-main detail-gallery-full"
          />
          {media.length > 1 && (
            <div className="detail-gallery-thumbs">
              {media.map((asset, idx) => (
                <button
                  key={asset.id}
                  type="button"
                  className={`detail-thumb-btn ${idx === activeImageIdx ? "active" : ""}`}
                  aria-label={`Pokaż zdjęcie ${idx + 1}`}
                  onClick={() => setActiveImageIdx(idx)}
                >
                  <img
                    src={getMediaAssetUrl(asset)}
                    alt={`Miniatura ${idx + 1}`}
                    className="detail-thumb-img"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="detail-gallery-empty">
          {PART_CATEGORY_LABELS[listing.part_category] || listing.part_category} • Brak dodanych zdjęć
        </div>
      )}

      {!isOwnListing && (
        <MatchScorePanel
          matchScore={listing.match_score}
          estimatedCashDeltaGrosze={listing.estimated_cash_delta_grosze}
          cashPayerHint={listing.cash_payer_hint}
          scoreBreakdown={listing.score_breakdown}
          myListings={myListings}
          defaultOpen
        />
      )}

      {listing.description && <div className="profile-bio-box">{listing.description}</div>}

      <div className="auth-grid-2">
        <div className="form-section-box">
          <div className="field-label mb-xs">Dane części i pojazdu</div>
          <div className="stack-sm text-sm">
            <div>
              <strong>Numer OEM:</strong> {listing.oem_number || "Nie podano"}
            </div>
            <div>
              <strong>Marka i model:</strong>{" "}
              {[listing.vehicle_make?.name, listing.model_name].filter(Boolean).join(" ") ||
                "Nie podano"}
            </div>
            <div>
              <strong>Silnik:</strong> {listing.engine_spec || "Nie podano"}
            </div>
            <div>
              <strong>Rocznik:</strong>{" "}
              {listing.year_from || listing.year_to
                ? `${listing.year_from || "?"} – ${listing.year_to || "?"}`
                : "Nie podano"}
            </div>
            {listing.oem_refs?.length > 0 && (
              <div>
                <strong>Zamienniki OEM:</strong>
                <div className="flex-row mt-xs">
                  {listing.oem_refs.map((ref) => (
                    <span key={ref.id} className="pill-badge pill-blue">
                      {ref.oem_number} ({OEM_REF_TYPE_LABELS[ref.ref_type] || ref.ref_type})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="form-section-box">
          <div className="field-label mb-xs">Checklista stanu technicznego</div>
          <div className="stack-sm text-sm">
            {Object.entries(listing.condition_checklist || {}).map(([key, val]) => (
              <div key={key} className="flex-between">
                <span className="text-muted">{CHECKLIST_FIELD_LABELS[key] || key}:</span>
                <strong>{formatChecklistValue(val)}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="form-section-box">
        <div className="field-label mb-xs">Logistyka, termin i rozliczenie</div>
        <div className="flex-row text-sm">
          <span className="pill-badge pill-gray">📍 {listing.city}</span>
          <span className="pill-badge pill-gray">
            {FULFILLMENT_MODE_LABELS[listing.fulfillment_mode] || listing.fulfillment_mode}
          </span>
          <span className="pill-badge pill-gray">
            {SETTLEMENT_MODE_LABELS[listing.settlement_mode] || listing.settlement_mode}
          </span>
          <span
            className={`pill-badge ${listing.urgency_mode === "URGENT" ? "pill-red" : "pill-blue"}`}
          >
            {listing.urgency_mode === "URGENT"
              ? `Pilne do ${formatDateTime(listing.available_until)}`
              : "Elastyczny termin"}
          </span>
        </div>
      </div>

      {listing.wants?.length > 0 && (
        <div className="form-section-box">
          <div className="field-label mb-xs">Czego wystawiający oczekuje w zamian</div>
          <div className="flex-row">
            {listing.wants.map((w) => (
              <span key={w.id} className="pill-badge pill-green">
                {formatWantLabel(w)}
                {w.notes ? ` — ${w.notes}` : ""}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="listing-footer">
        <div className="flex-row flex-center">
          <span className="pill-badge pill-blue">
            {ACCOUNT_TYPE_SHORT_LABELS[author.account_type] || author.account_type}
          </span>
          <strong>{getAuthorDisplayName(author)}</strong>
          <span className="text-xs text-muted">
            • Zaufanie: {author.trust_score ?? DEFAULT_TRUST_SCORE}/100
          </span>
        </div>
        <div className="flex-row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onOpenAuthor?.(author.id)}
          >
            Zobacz profil kontrahenta
          </button>
          {isOwnListing && onManageListing && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                onBack();
                onManageListing();
              }}
            >
              Zarządzaj ogłoszeniem →
            </button>
          )}
          {onPropose && !isOwnListing && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onPropose(listing)}
            >
              Złóż propozycję wymiany
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={onBack}>
            ← Wróć
          </button>
        </div>
      </div>
    </article>
  );
}
