import { useEffect, useState } from "react";
import {
  BUSINESS_SEGMENT_LABELS,
  CAPABILITY_CODE_LABELS,
  FUEL_TYPE_LABELS,
  PART_CATEGORY_LABELS,
} from "../../config/constants.js";
import { authApi, getMediaUrl, reputationApi } from "../../services/api/index.js";
import { Avatar, Modal } from "../../shared/ui/index.js";
import { formatDateTime } from "../../shared/utils/index.js";

const SHORT_TRUST_TIER_LABELS = {
  NEW: "Nowe konto",
  STANDARD: "Standardowe",
  TRUSTED: "Zaufany",
  VERIFIED_PARTNER: "Partner",
  RESTRICTED: "Ograniczone",
};

function formatReviewsCount(count) {
  if (!count) return "Brak ocen";
  if (count === 1) return "1 opinia";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} opinie`;
  }
  return `${count} opinii`;
}

export default function PublicProfileModal({ userId, onClose }) {
  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      authApi.getPublicUser(userId),
      reputationApi.getUserReviews(userId).catch(() => []),
    ])
      .then(([data, reviewsData]) => {
        if (active) {
          setProfile(data);
          setReviews(Array.isArray(reviewsData) ? reviewsData : []);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się pobrać profilu użytkownika.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const titleName = profile?.company_name || profile?.display_name || "Profil kontrahenta";

  const isBusiness = profile?.account_type === "BUSINESS";
  const metaParts = [];
  if (profile) {
    if (isBusiness && profile.business_segments?.length > 0) {
      metaParts.push(
        profile.business_segments
          .map((seg) => BUSINESS_SEGMENT_LABELS[seg] || seg)
          .join(", "),
      );
    }
    if (profile.city?.trim()) {
      metaParts.push(profile.city.trim());
    }
    if (isBusiness && profile.nip) {
      metaParts.push(`NIP ${profile.nip}`);
    }
  }

  const businessSpecRows = profile && isBusiness
    ? [
        {
          label: "Podzespoły",
          tags: (profile.part_specializations || []).map(
            (cat) => PART_CATEGORY_LABELS[cat] || cat,
          ),
        },
        {
          label: "Marki",
          tags: (profile.brand_specializations || []).map((make) => make.name),
        },
        {
          label: "Usługi",
          tags: (profile.capabilities || [])
            .filter((cap) => cap.is_active)
            .map((cap) => CAPABILITY_CODE_LABELS[cap.code] || cap.code),
        },
      ].filter((row) => row.tags.length > 0)
    : [];

  const totalReviewsCount = profile?.reviews_count ?? reviews.length;

  return (
    <Modal hideHeader ariaLabel={titleName} className="ppm-modal" onClose={onClose}>
      {loading || error ? (
        <div className="ppm-body">
          <div className="ppm-header">
            <div className="ppm-header-main">
              <h3 className="ppm-name">Profil kontrahenta</h3>
            </div>
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Zamknij okno"
              onClick={onClose}
            >
              ✕
            </button>
          </div>
          {loading ? (
            <div className="alert-box alert-info mb-0">Ładowanie profilu...</div>
          ) : (
            <div className="alert-box alert-error mb-0" role="alert">
              {error}
            </div>
          )}
        </div>
      ) : profile ? (
        <div className="ppm-body">
          <header className="ppm-header">
            <Avatar
              src={getMediaUrl(profile.avatar_media_id)}
              name={titleName}
              size="md"
              verificationStatus={profile.verification_status}
            />

            <div className="ppm-header-main">
              <div className="ppm-name-row">
                <h3 className="ppm-name">{titleName}</h3>
              </div>

              <div className="ppm-meta-line">
                <span className="ppm-meta-badge">
                  {isBusiness ? "Firma B2B" : "Osoba prywatna"}
                </span>
                {metaParts.map((part) => (
                  <span key={part} className="ppm-meta-item">
                    <span className="ppm-meta-dot" aria-hidden="true">
                      ·
                    </span>
                    <span>{part}</span>
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="modal-close-btn"
              aria-label="Zamknij okno"
              onClick={onClose}
            >
              ✕
            </button>
          </header>

          {profile.bio && <p className="ppm-bio">{profile.bio}</p>}

          <div className="ppm-metrics">
            <div className="ppm-metric-cell">
              <span className="ppm-metric-label">Zaufanie</span>
              <span className="ppm-metric-value">{profile.trust_score}/100</span>
              <span className="ppm-metric-sub">
                {SHORT_TRUST_TIER_LABELS[profile.trust_tier] || profile.trust_tier}
              </span>
            </div>

            <div className="ppm-metric-cell">
              <span className="ppm-metric-label">Ocena</span>
              <span className="ppm-metric-value">
                {profile.average_rating != null ? (
                  <>
                    <span className="ppm-star" aria-hidden="true">
                      ★
                    </span>{" "}
                    {Number(profile.average_rating).toFixed(1).replace(".", ",")}
                  </>
                ) : (
                  "—"
                )}
              </span>
              <span className="ppm-metric-sub">{formatReviewsCount(totalReviewsCount)}</span>
            </div>

            <div className="ppm-metric-cell">
              <span className="ppm-metric-label">Wymiany</span>
              <span className="ppm-metric-value">{profile.completed_deals_count}</span>
              <span className="ppm-metric-sub">Ukończone</span>
            </div>

            <div className="ppm-metric-cell">
              <span className="ppm-metric-label">Ogłoszenia</span>
              <span className="ppm-metric-value">{profile.active_listings_count}</span>
              <span className="ppm-metric-sub">Aktywne</span>
            </div>
          </div>

          {isBusiness && businessSpecRows.length > 0 && (
            <section className="ppm-section">
              <h4 className="ppm-section-title">Zakres i specjalizacja</h4>
              <div className="ppm-spec-list">
                {businessSpecRows.map((row) => (
                  <div key={row.label} className="ppm-spec-row">
                    <span className="ppm-spec-label">{row.label}</span>
                    <div className="ppm-tag-list">
                      {row.tags.map((tag) => (
                        <span key={tag} className="ppm-tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {!isBusiness && profile.vehicles?.length > 0 && (
            <section className="ppm-section">
              <h4 className="ppm-section-title">Garaż</h4>
              <div className="ppm-vehicle-list">
                {profile.vehicles.map((veh) => {
                  const fuelLabel = veh.fuel_type
                    ? FUEL_TYPE_LABELS[veh.fuel_type] || veh.fuel_type
                    : "";
                  const details = [veh.year, veh.engine_spec, fuelLabel]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <div key={veh.id} className="ppm-vehicle-row">
                      <span className="ppm-vehicle-title">
                        {veh.vehicle_make?.name} {veh.model_name}
                      </span>
                      {details && <span className="ppm-vehicle-details">{details}</span>}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="ppm-section">
            <h4 className="ppm-section-title">
              Opinie <span className="ppm-section-count">({reviews.length})</span>
            </h4>
            {reviews.length === 0 ? (
              <p className="ppm-empty-note">Brak opinii po zakończonych wymianach.</p>
            ) : (
              <div className="ppm-review-list">
                {reviews.map((rev) => (
                  <article key={rev.id} className="ppm-review-item">
                    <div className="ppm-review-top">
                      <div className="ppm-review-head">
                        <span className="ppm-review-rating">
                          <span className="ppm-star" aria-hidden="true">
                            ★
                          </span>{" "}
                          {rev.rating}/5
                        </span>
                        <span className="ppm-review-author">
                          {rev.reviewer?.company_name || rev.reviewer?.display_name}
                        </span>
                      </div>
                      <span className="ppm-review-date">{formatDateTime(rev.created_at)}</span>
                    </div>
                    {rev.comment && <p className="ppm-review-comment">{rev.comment}</p>}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Modal>
  );
}
