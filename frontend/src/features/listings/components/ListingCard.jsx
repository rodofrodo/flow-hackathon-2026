import {
  ACCOUNT_TYPE_SHORT_LABELS,
  FULFILLMENT_MODE_LABELS,
  LISTING_TYPE_LABELS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  SETTLEMENT_MODE_LABELS,
} from "../../../config/constants.js";
import { getMediaUrl } from "../../../services/api/index.js";
import { formatDateTime, formatGroszeToPln } from "../../../shared/utils/index.js";

function formatWantChip(want) {
  if (want.want_type === "PART_CATEGORY") {
    return PART_CATEGORY_LABELS[want.part_category] || want.part_category;
  }
  if (want.want_type === "OEM") {
    return `OEM ${want.oem_normalized}`;
  }
  return want.capability_code || "Usługa";
}

export default function ListingCard({
  listing,
  isOwnListing = false,
  onOpenDetail,
  onOpenAuthor,
  onManageListing,
}) {
  const author = listing.author || {};
  const isBusiness = author.account_type === "BUSINESS";
  const isVerifiedBiz = author.verification_status === "BUSINESS_VERIFIED";
  const isUrgent = listing.urgency_mode === "URGENT";
  const coverAsset = listing.media?.[0] || null;
  const coverSrc = coverAsset ? coverAsset.url || getMediaUrl(coverAsset.id) : "";

  const vehicleParts = [
    listing.vehicle_make?.name,
    listing.model_name,
    listing.engine_spec,
    listing.year_from || listing.year_to
      ? `${listing.year_from || "?"}–${listing.year_to || "?"}`
      : null,
  ].filter(Boolean);

  return (
    <article className="listing-card">
      <div className="listing-card-body-row">
        <div className="listing-cover-box" onClick={() => onOpenDetail?.(listing)}>
          {coverSrc ? (
            <img src={coverSrc} alt={listing.title} className="listing-cover-img" />
          ) : (
            <div className="listing-cover-placeholder">
              <span>{PART_CATEGORY_LABELS[listing.part_category] || listing.part_category}</span>
            </div>
          )}
          {listing.media?.length > 1 && (
            <span className="listing-photo-count">📷 {listing.media.length}</span>
          )}
        </div>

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
            <h2
              className="card-title-lg"
              style={{ cursor: onOpenDetail ? "pointer" : "default" }}
              onClick={() => onOpenDetail?.(listing)}
            >
              {listing.title}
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
            {vehicleParts.length > 0 && (
              <span className="pill-badge pill-gray">🚗 {vehicleParts.join(" · ")}</span>
            )}
            <span className="pill-badge pill-gray">
              📦 {FULFILLMENT_MODE_LABELS[listing.fulfillment_mode] || listing.fulfillment_mode}
            </span>
          </div>

          {listing.wants?.length > 0 && (
            <div className="flex-row mt-xs">
              <span className="text-xs text-muted" style={{ alignSelf: "center" }}>
                Szuka w zamian:
              </span>
              {listing.wants.map((w) => (
                <span key={w.id} className="pill-badge pill-green">
                  {formatWantChip(w)}
                </span>
              ))}
            </div>
          )}

          <div className="listing-footer">
            <div className="flex-row flex-center">
              <button
                type="button"
                className="author-link-btn"
                onClick={() => onOpenAuthor?.(author.id)}
              >
                👤 <strong>{author.company_name || author.display_name}</strong>
              </button>
              <span className="text-xs text-muted">
                • Zaufanie: <strong>{author.trust_score ?? 36}/100</strong> • 📍 {listing.city}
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
