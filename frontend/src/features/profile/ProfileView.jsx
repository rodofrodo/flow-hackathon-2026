import { useState } from "react";
import { TRUST_TIER_LABELS, VERIFICATION_STATUS_LABELS } from "../../config/constants.js";
import { CollapseReveal, StatsGrid } from "../../shared/ui/index.js";
import AuthPanel from "../auth/AuthPanel.jsx";
import CapabilitiesManager from "./CapabilitiesManager.jsx";
import MyGarageManager from "./MyGarageManager.jsx";
import ProfileEditForm from "./components/ProfileEditForm.jsx";
import ProfileIdentityHeader from "./components/ProfileIdentityHeader.jsx";
import TrustAndReviewsSection from "./components/TrustAndReviewsSection.jsx";

export default function ProfileView({
  user,
  onAuthSuccess,
  onLogout,
  onProfileUpdated,
  onSearchForVehicle = null,
  onCreateListingForVehicle = null,
}) {
  const [editingProfile, setEditingProfile] = useState(false);
  const [avatarPreviewId, setAvatarPreviewId] = useState(null);
  const [notice, setNotice] = useState("");

  if (!user) {
    return <AuthPanel onAuthSuccess={onAuthSuccess} />;
  }

  function openEdit() {
    setAvatarPreviewId(user.avatar_media_id || "");
    setNotice("");
    setEditingProfile(true);
  }

  function cancelEdit() {
    setAvatarPreviewId(null);
    setEditingProfile(false);
  }

  function handleSaved(updatedUser) {
    setAvatarPreviewId(null);
    setEditingProfile(false);
    setNotice("Zapisano zmiany w profilu konta.");
    if (onProfileUpdated) {
      onProfileUpdated(updatedUser);
    }
  }

  const verificationLabel =
    VERIFICATION_STATUS_LABELS[user.verification_status] || user.verification_status;
  const tierLabel = TRUST_TIER_LABELS[user.trust_tier] || user.trust_tier;

  return (
    <div>
      <section className="profile-card">
        <div className="profile-hero">
          <ProfileIdentityHeader
            account={user}
            avatarMediaId={editingProfile ? avatarPreviewId : user.avatar_media_id}
            showHeading
            showEmail
          />

          <div className="profile-actions">
            {!editingProfile && (
              <button type="button" className="btn btn-sm" onClick={openEdit}>
                Edytuj dane profilu
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={onLogout}>
              Wyloguj
            </button>
          </div>
        </div>

        <StatsGrid
          items={[
            { label: "Status weryfikacji", value: verificationLabel },
            { label: "Poziom zaufania", value: tierLabel, accent: "blue" },
            { label: "Wynik zaufania", value: `${user.trust_score} / 100`, accent: "green" },
            {
              label: "Wysyłka / Zasięg",
              value: user.supports_shipping
                ? `Wysyłka PL • ${user.service_radius_km} km`
                : `${user.service_radius_km} km`,
            },
          ]}
        />

        {notice && (
          <div className="alert-box alert-success mt-md" role="status">
            {notice}
          </div>
        )}

        <div className="mt-md">
          {!editingProfile && (
            <div className="profile-bio-box">
              {user.bio ? (
                user.bio
              ) : (
                <span className="text-subtle">
                  {user.account_type === "BUSINESS"
                    ? "Nie dodałeś jeszcze opisu konta. Kliknij „Edytuj dane profilu”, aby uzupełnić informacje o warsztacie i specjalizacjach."
                    : "Nie dodałeś jeszcze opisu konta. Kliknij „Edytuj dane profilu”, aby uzupełnić informacje o swoich autach lub poszukiwanych częściach."}
                </span>
              )}
            </div>
          )}

          <CollapseReveal open={editingProfile}>
            {editingProfile && (
              <ProfileEditForm
                key={user.id}
                user={user}
                avatarMediaId={avatarPreviewId ?? (user.avatar_media_id || "")}
                onAvatarMediaIdChange={setAvatarPreviewId}
                onCancel={cancelEdit}
                onSaved={handleSaved}
              />
            )}
          </CollapseReveal>
        </div>
      </section>

      {user.account_type === "BUSINESS" ? (
        <CapabilitiesManager />
      ) : (
        <MyGarageManager
          onSearchForVehicle={onSearchForVehicle}
          onCreateListingForVehicle={onCreateListingForVehicle}
        />
      )}

      <TrustAndReviewsSection userId={user.id} />
    </div>
  );
}
