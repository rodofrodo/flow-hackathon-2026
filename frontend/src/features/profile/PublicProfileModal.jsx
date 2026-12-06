import { useEffect, useState } from "react";
import {
  ACCOUNT_TYPE_LABELS,
  CAPABILITY_CODE_LABELS,
  TRUST_TIER_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "../../config/constants.js";
import { authApi, getMediaUrl } from "../../services/api/index.js";
import { Avatar, Modal, StatsGrid } from "../../shared/ui/index.js";

export default function PublicProfileModal({ userId, onClose }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    authApi
      .getPublicUser(userId)
      .then((data) => {
        if (active) {
          setProfile(data);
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
        <div className="alert-box alert-error">{error}</div>
      ) : profile ? (
        <div className="stack-md">
          <div className="profile-identity">
            <Avatar src={getMediaUrl(profile.avatar_media_id)} name={titleName} size="md" />
            <div>
              <div className="profile-name-row">
                <span className="pill-badge pill-blue">
                  {ACCOUNT_TYPE_LABELS[profile.account_type] || profile.account_type}
                </span>
                <span
                  className={`pill-badge ${
                    profile.verification_status === "BUSINESS_VERIFIED"
                      ? "pill-green"
                      : "pill-gray"
                  }`}
                >
                  {VERIFICATION_STATUS_LABELS[profile.verification_status] ||
                    profile.verification_status}
                </span>
              </div>
              <div className="profile-meta-pills">
                <span className="profile-meta-pill">👤 {profile.display_name}</span>
                <span className="profile-meta-pill">📍 {profile.city || "Polska"}</span>
                {profile.nip && <span className="profile-meta-pill">🏢 NIP: {profile.nip}</span>}
                <span className="profile-meta-pill">
                  {profile.supports_shipping
                    ? `📦 Wysyłka PL • ${profile.service_radius_km} km`
                    : `🚗 Odbiór do ${profile.service_radius_km} km`}
                </span>
              </div>
            </div>
          </div>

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

          {profile.capabilities?.length > 0 && (
            <div>
              <div className="field-label mb-xs">Specjalizacje warsztatu</div>
              <div className="flex-row">
                {profile.capabilities
                  .filter((cap) => cap.is_active)
                  .map((cap) => (
                    <span key={cap.capability_id} className="pill-badge pill-green">
                      {CAPABILITY_CODE_LABELS[cap.code] || cap.code} · {cap.proficiency_level}/5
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
        </div>
      ) : null}
    </Modal>
  );
}
