import { useEffect, useState } from "react";
import {
  BUSINESS_SEGMENT_LABELS,
  CAPABILITY_CODE_LABELS,
  FUEL_TYPE_LABELS,
  PART_CATEGORY_LABELS,
  TRUST_TIER_LABELS,
} from "../../config/constants.js";
import { authApi, reputationApi } from "../../services/api/index.js";
import { Modal, StatsGrid } from "../../shared/ui/index.js";
import { formatDateTime } from "../../shared/utils/index.js";
import ProfileIdentityHeader from "./components/ProfileIdentityHeader.jsx";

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

  return (
    <Modal title={titleName} subtitle="Profil publiczny kontrahenta" wide onClose={onClose}>
      {loading ? (
        <div className="alert-box alert-info">Ładowanie profilu...</div>
      ) : error ? (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      ) : profile ? (
        <div className="stack-md">
          <ProfileIdentityHeader account={profile} showHeading={false} showFulfillment />

          <StatsGrid
            items={[
              {
                label: "Wynik zaufania",
                value: `${profile.trust_score} / 100`,
                accent: "green",
              },
              {
                label: "Poziom zaufania",
                value: TRUST_TIER_LABELS[profile.trust_tier] || profile.trust_tier,
                accent: "blue",
              },
              { label: "Aktywne ogłoszenia", value: profile.active_listings_count },
              {
                label: "Ukończone wymiany / Ocena",
                value:
                  profile.average_rating != null
                    ? `${profile.completed_deals_count} (★ ${profile.average_rating})`
                    : `${profile.completed_deals_count}`,
              },
            ]}
          />

          {profile.bio && <div className="profile-bio-box">{profile.bio}</div>}

          {profile.account_type === "BUSINESS" ? (
            <>
              {profile.business_segments?.length > 0 && (
                <div>
                  <div className="field-label mb-xs">Profil działalności</div>
                  <div className="flex-row">
                    {profile.business_segments.map((seg) => (
                      <span key={seg} className="pill-badge pill-blue">
                        {BUSINESS_SEGMENT_LABELS[seg] || seg}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {profile.part_specializations?.length > 0 && (
                <div>
                  <div className="field-label mb-xs">Specjalizacje podzespołów</div>
                  <div className="flex-row">
                    {profile.part_specializations.map((cat) => (
                      <span key={cat} className="pill-badge pill-green">
                        {PART_CATEGORY_LABELS[cat] || cat}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {profile.brand_specializations?.length > 0 && (
                <div>
                  <div className="field-label mb-xs">Obsługiwane marki</div>
                  <div className="flex-row">
                    {profile.brand_specializations.map((make) => (
                      <span key={make.vehicle_make_id} className="pill-badge pill-gray">
                        {make.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {profile.capabilities?.some((cap) => cap.is_active) && (
                <div>
                  <div className="field-label mb-xs">Usługi warsztatowe</div>
                  <div className="flex-row">
                    {profile.capabilities
                      .filter((cap) => cap.is_active)
                      .map((cap) => (
                        <span key={cap.capability_id} className="pill-badge pill-gray">
                          {CAPABILITY_CODE_LABELS[cap.code] || cap.code}
                        </span>
                      ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            profile.vehicles?.length > 0 && (
              <div>
                <div className="field-label mb-xs">Pojazdy w garażu</div>
                <div className="flex-row">
                  {profile.vehicles.map((veh) => {
                    const fuel = veh.fuel_type
                      ? FUEL_TYPE_LABELS[veh.fuel_type] || veh.fuel_type
                      : "";
                    const details = [veh.engine_spec, fuel].filter(Boolean).join(", ");
                    return (
                      <span key={veh.id} className="pill-badge pill-gray">
                        {veh.vehicle_make?.name} {veh.model_name} ({veh.year})
                        {details ? ` • ${details}` : ""}
                      </span>
                    );
                  })}
                </div>
              </div>
            )
          )}

          <div className="stack-sm">
            <div className="field-label">Oceny kontrahenta ({reviews.length})</div>
            {reviews.length === 0 ? (
              <div className="text-sm text-muted">Brak ocen po zakończonych transakcjach.</div>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="form-section-box stack-sm text-sm">
                  <div className="flex-between">
                    <strong>
                      {"★".repeat(rev.rating)}
                      {"☆".repeat(Math.max(0, 5 - rev.rating))} ({rev.rating}/5) —{" "}
                      {rev.reviewer?.company_name || rev.reviewer?.display_name}
                    </strong>
                    <span className="text-xs text-muted">{formatDateTime(rev.created_at)}</span>
                  </div>
                  {rev.comment && <div>{rev.comment}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
