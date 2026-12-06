import { useState } from "react";
import { ACCOUNT_TYPE_SHORT_LABELS, TRUST_TIER_LABELS } from "../../config/constants.js";
import { getMediaUrl } from "../../services/api/index.js";
import { Avatar, CollapseReveal } from "../../shared/ui/index.js";
import AuthPanel from "../auth/AuthPanel.jsx";
import CapabilitiesManager from "./CapabilitiesManager.jsx";
import MyGarageManager from "./MyGarageManager.jsx";
import ProfileEditForm from "./components/ProfileEditForm.jsx";
import TrustAndReviewsSection from "./components/TrustAndReviewsSection.jsx";
import VerifiedBadge from "./components/VerifiedBadge.jsx";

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
    setNotice("Zapisano zmiany w profilu.");
    if (onProfileUpdated) {
      onProfileUpdated(updatedUser);
    }
  }

  const titleName = user.company_name || user.display_name;
  const displayedAvatarId = editingProfile ? avatarPreviewId : user.avatar_media_id;
  const accountLabel = ACCOUNT_TYPE_SHORT_LABELS[user.account_type] || user.account_type;
  const tierLabel = TRUST_TIER_LABELS[user.trust_tier] || user.trust_tier;

  return (
    <div>
      <section className="profile-card profile-hero-card">
        <div className="profile-hero-layout">
          <div className="profile-avatar-col">
            <Avatar src={getMediaUrl(displayedAvatarId)} name={titleName} size="lg" />
          </div>

          <div className="profile-hero-main">
            <div className="profile-hero-top">
              <div className="profile-name-row">
                <h2 className="profile-name-lg">{titleName}</h2>
                <VerifiedBadge verificationStatus={user.verification_status} />
              </div>

              <div className="profile-actions">
                {editingProfile ? (
                  <button type="button" className="btn btn-sm" onClick={cancelEdit}>
                    Zamknij edycję
                  </button>
                ) : (
                  <button type="button" className="btn btn-sm" onClick={openEdit}>
                    Edytuj profil
                  </button>
                )}
                <button type="button" className="btn btn-sm btn-ghost" onClick={onLogout}>
                  Wyloguj
                </button>
              </div>
            </div>

            <div className="profile-badges-row">
              <span className="pill-badge pill-blue">{accountLabel}</span>
              <span className="pill-badge profile-trust-pill">
                {tierLabel} • {user.trust_score}/100
              </span>
              {user.account_type === "BUSINESS" && user.nip && (
                <span className="pill-badge pill-gray">NIP {user.nip}</span>
              )}
            </div>

            {!editingProfile && (
              <div className="profile-bio-wrap">
                {user.bio ? (
                  <p className="profile-bio-inline">{user.bio}</p>
                ) : (
                  <p className="profile-bio-inline profile-bio-empty">
                    {user.account_type === "BUSINESS"
                      ? "Brak opisu warsztatu."
                      : "Brak opisu konta."}{" "}
                    <button type="button" className="auth-link-btn" onClick={openEdit}>
                      Dodaj opis
                    </button>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {notice && (
          <div className="alert-box alert-success mt-md mb-0" role="status">
            {notice}
          </div>
        )}

        <CollapseReveal open={editingProfile}>
          {editingProfile && (
            <div className="profile-edit-divider">
              <ProfileEditForm
                key={user.id}
                user={user}
                avatarMediaId={avatarPreviewId ?? (user.avatar_media_id || "")}
                onAvatarMediaIdChange={setAvatarPreviewId}
                onCancel={cancelEdit}
                onSaved={handleSaved}
              />
            </div>
          )}
        </CollapseReveal>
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
