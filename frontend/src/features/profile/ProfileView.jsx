import { useState } from "react";
import {
  ACCOUNT_TYPE_LABELS,
  MAX_MEDIA_BYTES,
  TRUST_TIER_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "../../config/constants.js";
import { authApi, getMediaUrl, mediaApi } from "../../services/api/index.js";
import { Avatar, BioField, CollapseReveal, StatsGrid } from "../../shared/ui/index.js";
import AuthPanel from "../auth/AuthPanel.jsx";
import CapabilitiesManager from "./CapabilitiesManager.jsx";

export default function ProfileView({ user, onAuthSuccess, onLogout, onProfileUpdated }) {
  const [editingProfile, setEditingProfile] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [companyNameDraft, setCompanyNameDraft] = useState("");
  const [nipDraft, setNipDraft] = useState("");
  const [cityDraft, setCityDraft] = useState("");
  const [postalCodeDraft, setPostalCodeDraft] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [radiusDraft, setRadiusDraft] = useState(50);
  const [supportsShippingDraft, setSupportsShippingDraft] = useState(true);
  const [bioDraft, setBioDraft] = useState("");
  const [avatarMediaIdDraft, setAvatarMediaIdDraft] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!user) {
    return <AuthPanel onAuthSuccess={onAuthSuccess} />;
  }

  const trimmedDraftLen = bioDraft.trim().length;
  const bioStatus =
    trimmedDraftLen === 0
      ? { type: "neutral", text: "Opisz profil warsztatu, specjalizacje lub jakich części szukasz" }
      : trimmedDraftLen < 30
        ? { type: "warn", text: "Dobry początek — dopisz obsługiwane marki i tryb wysyłki" }
        : { type: "ok", text: "✓ Czytelny opis konta" };

  function openEdit() {
    setDisplayNameDraft(user.display_name || "");
    setCompanyNameDraft(user.company_name || "");
    setNipDraft(user.nip || "");
    setCityDraft(user.city || "");
    setPostalCodeDraft(user.postal_code || "");
    setPhoneDraft(user.phone || "");
    setRadiusDraft(user.service_radius_km ?? 50);
    setSupportsShippingDraft(user.supports_shipping !== false);
    setBioDraft(user.bio || "");
    setAvatarMediaIdDraft(user.avatar_media_id || "");
    setError("");
    setNotice("");
    setEditingProfile(true);
  }

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_MEDIA_BYTES) {
      setError("Zdjęcie avatara nie może przekraczać 8 MB.");
      return;
    }
    setError("");
    setUploadingAvatar(true);
    try {
      const asset = await mediaApi.uploadMedia(file);
      setAvatarMediaIdDraft(asset.id);
    } catch (err) {
      setError(err.message || "Nie udało się wgrać avatara.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const updated = await authApi.updateProfile({
        display_name: displayNameDraft.trim(),
        company_name: user.account_type === "BUSINESS" ? companyNameDraft.trim() || null : null,
        nip: user.account_type === "BUSINESS" ? nipDraft.trim() || "" : null,
        city: cityDraft.trim(),
        postal_code: postalCodeDraft.trim() || null,
        phone: phoneDraft.trim() || null,
        service_radius_km: Number(radiusDraft) || 50,
        supports_shipping: Boolean(supportsShippingDraft),
        bio: bioDraft.trim(),
        avatar_media_id: avatarMediaIdDraft || "",
      });
      setEditingProfile(false);
      setNotice("Zapisano zmiany w profilu konta.");
      if (onProfileUpdated) {
        onProfileUpdated(updated);
      }
    } catch (err) {
      setError(err.message || "Nie udało się zapisać zmian profilu.");
    } finally {
      setSaving(false);
    }
  }

  const titleName = user.company_name || user.display_name;
  const verificationLabel =
    VERIFICATION_STATUS_LABELS[user.verification_status] || user.verification_status;
  const tierLabel = TRUST_TIER_LABELS[user.trust_tier] || user.trust_tier;
  const activeAvatarSrc = getMediaUrl(editingProfile ? avatarMediaIdDraft : user.avatar_media_id);

  return (
    <div>
      <section className="profile-card">
        <div className="profile-hero">
          <div className="profile-identity">
            <Avatar src={activeAvatarSrc} name={titleName} size="md" />

            <div>
              <div className="profile-name-row">
                <h2 className="profile-name">{titleName}</h2>
                <span className="pill-badge pill-blue">
                  {ACCOUNT_TYPE_LABELS[user.account_type] || user.account_type}
                </span>
                {user.verification_status === "BUSINESS_VERIFIED" && (
                  <span className="pill-badge pill-green">✓ Firma zweryfikowana</span>
                )}
              </div>

              <div className="profile-meta-pills">
                <span className="profile-meta-pill">👤 {user.display_name}</span>
                <span className="profile-meta-pill">📍 {user.city || "Polska"}</span>
                {user.nip && <span className="profile-meta-pill">🏢 NIP: {user.nip}</span>}
                <span className="profile-meta-pill">✉ {user.email}</span>
              </div>
            </div>
          </div>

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

        {notice && <div className="alert-box alert-success mt-md">{notice}</div>}

        <div className="mt-md">
          {!editingProfile && (
            <div className="profile-bio-box">
              {user.bio ? (
                user.bio
              ) : (
                <span className="text-subtle">
                  Nie dodałeś jeszcze opisu konta. Kliknij „Edytuj dane profilu”, aby uzupełnić
                  informacje o warsztacie lub częściach.
                </span>
              )}
            </div>
          )}

          <CollapseReveal open={editingProfile}>
            <form onSubmit={handleSaveProfile} style={{ paddingTop: "8px" }}>
              {error && <div className="alert-box alert-error">{error}</div>}

              {user.verification_status === "BUSINESS_VERIFIED" && (
                <div className="alert-box alert-info mb-md">
                  Uwaga: zmiana nazwy firmy lub numeru NIP cofnie status weryfikacji do
                  „Niezweryfikowane” do czasu ponownego zatwierdzenia.
                </div>
              )}

              <div className="avatar-upload-bar mb-md">
                <Avatar src={getMediaUrl(avatarMediaIdDraft)} name={titleName} size="sm" />
                <div className="flex-row">
                  <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                    {uploadingAvatar ? "Wgrywanie..." : "Wgraj logo / zdjęcie"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      disabled={uploadingAvatar}
                      onChange={handleAvatarUpload}
                    />
                  </label>
                  {avatarMediaIdDraft && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setAvatarMediaIdDraft("")}
                    >
                      Usuń zdjęcie
                    </button>
                  )}
                </div>
              </div>

              <div className="auth-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="profile-display-name">
                    Osoba kontaktowa / Nazwa
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    className="auth-input"
                    value={displayNameDraft}
                    onChange={(e) => setDisplayNameDraft(e.target.value)}
                    required
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="profile-city">
                    Miejscowość
                  </label>
                  <input
                    id="profile-city"
                    type="text"
                    className="auth-input"
                    value={cityDraft}
                    onChange={(e) => setCityDraft(e.target.value)}
                    required
                  />
                </div>
              </div>

              {user.account_type === "BUSINESS" && (
                <div className="auth-grid-2">
                  <div className="field-group">
                    <label className="field-label" htmlFor="profile-company-name">
                      Nazwa firmy / warsztatu
                    </label>
                    <input
                      id="profile-company-name"
                      type="text"
                      className="auth-input"
                      value={companyNameDraft}
                      onChange={(e) => setCompanyNameDraft(e.target.value)}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="profile-nip">
                      NIP (10 cyfr)
                    </label>
                    <input
                      id="profile-nip"
                      type="text"
                      className="auth-input"
                      placeholder="np. 123-456-32-18"
                      value={nipDraft}
                      onChange={(e) => setNipDraft(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="auth-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="profile-phone">
                    Telefon kontaktowy
                  </label>
                  <input
                    id="profile-phone"
                    type="text"
                    className="auth-input"
                    placeholder="+48 600 000 000"
                    value={phoneDraft}
                    onChange={(e) => setPhoneDraft(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="profile-postal">
                    Kod pocztowy
                  </label>
                  <input
                    id="profile-postal"
                    type="text"
                    className="auth-input"
                    placeholder="44-100"
                    value={postalCodeDraft}
                    onChange={(e) => setPostalCodeDraft(e.target.value)}
                  />
                </div>
              </div>

              <div className="auth-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="profile-radius">
                    Zasięg lokalny (km)
                  </label>
                  <input
                    id="profile-radius"
                    type="number"
                    min={1}
                    max={500}
                    className="auth-input"
                    value={radiusDraft}
                    onChange={(e) => setRadiusDraft(e.target.value)}
                  />
                </div>

                <div className="field-group" style={{ justifyContent: "flex-end" }}>
                  <label className="inline-checkbox" style={{ paddingTop: "24px" }}>
                    <input
                      type="checkbox"
                      checked={supportsShippingDraft}
                      onChange={(e) => setSupportsShippingDraft(e.target.checked)}
                    />
                    <span>Wysyłam części kurierem na terenie Polski</span>
                  </label>
                </div>
              </div>

              <BioField
                id="profile-bio-edit"
                value={bioDraft}
                onChange={setBioDraft}
                statusHint={bioStatus}
              />

              <div className="flex-row">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={saving || uploadingAvatar}
                >
                  {saving ? "Zapisywanie..." : "Zapisz zmiany"}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={saving}
                  onClick={() => setEditingProfile(false)}
                >
                  Anuluj
                </button>
              </div>
            </form>
          </CollapseReveal>
        </div>
      </section>

      <CapabilitiesManager />
    </div>
  );
}
