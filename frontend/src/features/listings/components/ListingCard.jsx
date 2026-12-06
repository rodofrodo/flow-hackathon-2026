import {
  ACCOUNT_TYPE_SHORT_LABELS,
  DEFAULT_TRUST_SCORE,
  FULFILLMENT_MODE_LABELS,
  LISTING_TYPE_LABELS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  SETTLEMENT_MODE_LABELS,
} from "../../../config/constants.js";
import { formatDateTime, formatGroszeToPln } from "../../../shared/utils/index.js";
import {
  formatVehicleSummary,
  formatWantLabel,
  getAuthorDisplayName,
  getMediaAssetUrl,
} from "../listingHelpers.js";
import MatchScorePanel from "./MatchScorePanel.jsx";

export default function ListingCard({
  listing,
  myListings = [],
  isOwnListing = false,
  onOpenDetail,
  onOpenAuthor,
  onManageListing,
  onPropose,
}) {
  const author = listing.author || {};
  const isBusiness = author.account_type === "BUSINESS";
  const isVerifiedBiz = author.verification_status === "BUSINESS_VERIFIED";
  const isUrgent = listing.urgency_mode === "URGENT";
  const coverSrc = getMediaAssetUrl(listing.media?.[0]);
  const vehicleSummary = formatVehicleSummary(listing);
  const authorName = getAuthorDisplayName(author);

  return (
    <article className="listing-card">
      <div className="listing-card-body-row">
        <button
          type="button"
          className="listing-cover-box cover-trigger-btn"
          aria-label={`Otwórz szczegóły ogłoszenia: ${listing.title}`}
          onClick={() => onOpenDetail?.(listing)}
        >
          {coverSrc ? (
            <img src={coverSrc} alt={listing.title} className="listing-cover-img" />
          ) : (
            <span className="listing-cover-placeholder">
              {PART_CATEGORY_LABELS[listing.part_category] || listing.part_category}
            </span>
          )}
          {listing.media?.length > 1 && (
            <span className="listing-photo-count">📷 {listing.media.length}</span>
          )}
        </button>

        <div className="listing-main-col">
          <div className="listing-card-top">
            <div className="flex-row">
              <span className={`pill-badge ${isBusiness ? "pill-blue" : "pill-gray"}`}>
                {ACCOUNT_TYPE_SHORT_LABELS[author.account_type] || author.account_type}
              </span>
              {isVerifiedBiz && <span className="pill-badge pill-green">✓ Zweryfikowany NIP</span>}
              <span className="pill-badge pill-gray">
                {LISTING_TYPE_LABELS[listing.listing_type] || listing.listing_type}
              </span>
              <span className="pill-badge pill-gray">
                {PART_CATEGORY_LABELS[listing.part_category] || listing.part_category}
              </span>
              <span className={`pill-badge ${isUrgent ? "pill-red" : "pill-blue"}`}>
                {isUrgent
                  ? `⏰ Pilne do: ${formatDateTime(listing.available_until)}`
                  : "🕒 Elastyczny termin"}
              </span>
            </div>

            <div className="listing-value-box">
              <div className="listing-value-amount">
                {formatGroszeToPln(listing.estimated_value_grosze)}
              </div>
              <div className="text-2xs text-muted">
                {listing.settlement_mode === "BARTER_ONLY" ? "Czysty barter" : "Barter / dopłata"}
              </div>
            </div>
          </div>

          <div>
            <h2 className="card-title-lg">
              <button
                type="button"
                className="listing-title-btn"
                onClick={() => onOpenDetail?.(listing)}
              >
                {listing.title}
              </button>
            </h2>
            {listing.description && <p className="card-desc">{listing.description}</p>}
          </div>

          <div className="listing-specs-strip">
            <span className="pill-badge pill-amber">
              Stan: {PART_CONDITION_LABELS[listing.condition] || listing.condition}
            </span>
            {listing.oem_number && (
              <span className="pill-badge pill-blue">OEM: {listing.oem_number}</span>
            )}
            {vehicleSummary && <span className="pill-badge pill-gray">🚗 {vehicleSummary}</span>}
            <span className="pill-badge pill-gray">
              📦 {FULFILLMENT_MODE_LABELS[listing.fulfillment_mode] || listing.fulfillment_mode}
            </span>
          </div>

          {listing.wants?.length > 0 && (
            <div className="flex-row mt-xs flex-center">
              <span className="text-xs text-muted">Szuka w zamian:</span>
              {listing.wants.map((w) => (
                <span key={w.id} className="pill-badge pill-green">
                  {formatWantLabel(w)}
                </span>
              ))}
            </div>
          )}

          {!isOwnListing && (
            <MatchScorePanel
              matchScore={listing.match_score}
              estimatedCashDeltaGrosze={listing.estimated_cash_delta_grosze}
              cashPayerHint={listing.cash_payer_hint}
              scoreBreakdown={listing.score_breakdown}
              myListings={myListings}
            />
          )}

          <div className="listing-footer">
            <div className="flex-row flex-center">
              <button
                type="button"
                className="author-link-btn"
                onClick={() => onOpenAuthor?.(author.id)}
              >
                👤 <strong>{authorName}</strong>
              </button>
              <span className="text-xs text-muted">
                • Zaufanie: <strong>{author.trust_score ?? DEFAULT_TRUST_SCORE}/100</strong> • 📍{" "}
                {listing.city}
                {listing.distance_km != null ? ` (${listing.distance_km} km)` : ""}
              </span>
            </div>

            <div className="flex-row flex-center">
              <span className="text-xs text-muted">
                {SETTLEMENT_MODE_LABELS[listing.settlement_mode]}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onOpenDetail?.(listing)}
              >
                Szczegóły
              </button>
              {!isOwnListing && onPropose && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onPropose(listing)}
                >
                  Złóż propozycję
                </button>
              )}
              {isOwnListing && onManageListing && (
                <button type="button" className="btn btn-primary btn-sm" onClick={onManageListing}>
                  Zarządzaj →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
