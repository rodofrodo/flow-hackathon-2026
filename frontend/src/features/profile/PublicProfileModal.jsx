import { useEffect, useState } from "react";
import { CAPABILITY_CODE_LABELS, TRUST_TIER_LABELS } from "../../config/constants.js";
import { authApi } from "../../services/api/index.js";
import { Modal, StatsGrid } from "../../shared/ui/index.js";
import ProfileIdentityHeader from "./components/ProfileIdentityHeader.jsx";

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
