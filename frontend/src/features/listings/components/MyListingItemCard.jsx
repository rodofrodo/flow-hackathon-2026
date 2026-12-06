import {
  LISTING_TYPE_LABELS,
  MAX_LISTING_PHOTOS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
} from "../../../config/constants.js";
import { ConfirmActionButton } from "../../../shared/ui/index.js";
import { formatDateTime, formatGroszeToPln } from "../../../shared/utils/index.js";
import { getListingStatusMeta, getMediaAssetUrl } from "../listingHelpers.js";

export default function MyListingItemCard({
  listing,
  isBusy,
  onOpenDetail,
  onEdit,
  onStatusChange,
  onDelete,
}) {
  const statusMeta = getListingStatusMeta(listing.status);
  const coverSrc = getMediaAssetUrl(listing.media?.[0]);
  const canEdit = listing.status !== "COMPLETED";

  return (
    <article className="my-listing-card">
      <div className="listing-card-body-row">
        {coverSrc && (
          <button
            type="button"
            className="listing-cover-box cover-trigger-btn"
            aria-label={`Podgląd ogłoszenia: ${listing.title}`}
            onClick={() => onOpenDetail?.(listing)}
          >
            <img src={coverSrc} alt={listing.title} className="listing-cover-img" />
          </button>
        )}

        <div className="listing-main-col">
          <div className="listing-card-top">
            <div className="flex-row">
              <span className={`pill-badge ${statusMeta.className}`}>{statusMeta.label}</span>
              <span className="pill-badge pill-gray">
                {LISTING_TYPE_LABELS[listing.listing_type] || listing.listing_type}
              </span>
              <span className="pill-badge pill-gray">
                {PART_CATEGORY_LABELS[listing.part_category] || listing.part_category}
              </span>
              {listing.urgency_mode === "URGENT" && (
                <span className="pill-badge pill-red">
                  ⏰ Do {formatDateTime(listing.available_until)}
                </span>
              )}
            </div>

            {listing.estimated_value_grosze > 0 && (
              <strong className="text-sm">
                {formatGroszeToPln(listing.estimated_value_grosze)}
              </strong>
            )}
          </div>

          <div>
            <h3 className="card-title-md">
              <button
                type="button"
                className="listing-title-btn"
                onClick={() => onOpenDetail?.(listing)}
              >
                {listing.title}
              </button>
            </h3>
            <div className="flex-row text-xs text-muted mt-xs">
              <span>{PART_CONDITION_LABELS[listing.condition] || listing.condition}</span>
              {listing.oem_number && <span>• OEM: {listing.oem_number}</span>}
              <span>
                • Zdjęcia: {listing.media?.length || 0}/{MAX_LISTING_PHOTOS}
              </span>
              <span>• 📍 {listing.city}</span>
            </div>
          </div>

          <div className="my-listing-actions">
            <div className="flex-row">
              <button type="button" className="btn btn-sm" onClick={() => onOpenDetail?.(listing)}>
                Podgląd
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={isBusy}
                  onClick={() => onEdit(listing)}
                >
                  ✏️ Edytuj
                </button>
              )}
              {listing.status === "ACTIVE" ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={isBusy}
                  onClick={() => onStatusChange(listing, "PAUSED")}
                >
                  ⏸ Wstrzymaj
                </button>
              ) : canEdit && listing.status !== "EXPIRED" ? (
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  disabled={isBusy}
                  onClick={() => onStatusChange(listing, "ACTIVE")}
                >
                  ▶ Aktywuj
                </button>
              ) : null}
              {listing.status !== "ARCHIVED" && canEdit && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={isBusy}
                  onClick={() => onStatusChange(listing, "ARCHIVED")}
                >
                  Archiwizuj
                </button>
              )}
              {listing.status !== "ARCHIVED" && (
                <ConfirmActionButton
                  label="🗑 Usuń"
                  confirmLabel="Potwierdź usunięcie"
                  busyLabel="Usuwanie..."
                  busy={isBusy}
                  onConfirm={() => onDelete(listing)}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
