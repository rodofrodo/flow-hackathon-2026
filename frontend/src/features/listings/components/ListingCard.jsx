import { DEFAULT_TRUST_SCORE, PART_CATEGORY_LABELS } from "../../../config/constants.js";
import { getMediaUrl } from "../../../services/api/index.js";
import { Avatar } from "../../../shared/ui/index.js";
import { getAuthorDisplayName, getMediaAssetUrl } from "../listingHelpers.js";

export default function ListingCard({ listing, onOpenDetail, onOpenAuthor }) {
  const author = listing.author || {};
  const coverSrc = getMediaAssetUrl(listing.media?.[0]);
  const authorName = getAuthorDisplayName(author);

  function handleCardClick(e) {
    if (e.target.closest("button, a")) return;
    onOpenDetail?.(listing);
  }

  return (
    <article className="listing-card listing-card-clickable" onClick={handleCardClick}>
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

          <div className="listing-footer">
            <div className="flex-row flex-center">
              <button
                type="button"
                className="author-link-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenAuthor?.(author.id);
                }}
              >
                <Avatar
                  src={getMediaUrl(author.avatar_media_id)}
                  name={authorName}
                  size="xs"
                  verificationStatus={author.verification_status}
                />
                <strong>{authorName}</strong>
              </button>
              <span className="text-xs text-muted">
                • Zaufanie: <strong>{author.trust_score ?? DEFAULT_TRUST_SCORE}/100</strong> • 📍{" "}
                {listing.city}
                {listing.distance_km != null ? ` (${listing.distance_km} km)` : ""}
              </span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
