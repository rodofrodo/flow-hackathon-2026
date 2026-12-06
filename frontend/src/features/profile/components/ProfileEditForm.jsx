import { useRef, useState } from "react";
import { MAX_MEDIA_BYTES } from "../../../config/constants.js";
import { authApi, getMediaUrl, mediaApi } from "../../../services/api/index.js";
import { Avatar, BioField } from "../../../shared/ui/index.js";

export default function ProfileEditForm({
  user,
  avatarMediaId,
  onAvatarMediaIdChange,
  onCancel,
  onSaved,
}) {
  const fileInputRef = useRef(null);
  const [displayName, setDisplayName] = useState(user.display_name || "");
  const [companyName, setCompanyName] = useState(user.company_name || "");
  const [nip, setNip] = useState(user.nip || "");
  const [city, setCity] = useState(user.city || "");
  const [postalCode, setPostalCode] = useState(user.postal_code || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [serviceRadiusKm, setServiceRadiusKm] = useState(user.service_radius_km ?? 50);
  const [supportsShipping, setSupportsShipping] = useState(user.supports_shipping !== false);
  const [bio, setBio] = useState(user.bio || "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const titleName = user.company_name || user.display_name;
  const isBusiness = user.account_type === "BUSINESS";
  const trimmedBioLen = bio.trim().length;
  const bioStatus =
    trimmedBioLen === 0
      ? {
          type: "neutral",
          text: isBusiness
            ? "Opisz profil warsztatu, specjalizacje lub jakich części szukasz"
            : "Opisz swoje auta, jakich części szukasz lub co masz na wymianę",
        }
      : trimmedBioLen < 30
        ? {
            type: "warn",
            text: isBusiness
              ? "Dobry początek — dopisz obsługiwane marki i tryb wysyłki"
              : "Dobry początek — dopisz model auta i preferowany odbiór/wysyłkę",
          }
        : { type: "ok", text: "✓ Czytelny opis konta" };

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_MEDIA_BYTES) {
      setError(`Zdjęcie avatara nie może przekraczać ${MAX_MEDIA_BYTES / (1024 * 1024)} MB.`);
      return;
    }
    setError("");
    setUploadingAvatar(true);
    try {
      const asset = await mediaApi.uploadMedia(file);
      onAvatarMediaIdChange(asset.id);
    } catch (err) {
      setError(err.message || "Nie udało się wgrać avatara.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const updated = await authApi.updateProfile({
        display_name: displayName.trim(),
        company_name: user.account_type === "BUSINESS" ? companyName.trim() || null : null,
        nip: user.account_type === "BUSINESS" ? nip.trim() || "" : null,
        city: city.trim(),
        postal_code: postalCode.trim() || null,
        phone: phone.trim() || null,
        service_radius_km: Number(serviceRadiusKm) || 50,
        supports_shipping: Boolean(supportsShipping),
        bio: bio.trim(),
        avatar_media_id: avatarMediaId || "",
      });
      onSaved(updated);
    } catch (err) {
      setError(err.message || "Nie udało się zapisać zmian profilu.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="profile-edit-form" onSubmit={handleSubmit}>
      {error && (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      )}

      {user.verification_status === "BUSINESS_VERIFIED" && (
        <div className="alert-box alert-info mb-md">
          Uwaga: zmiana nazwy firmy lub numeru NIP cofnie status weryfikacji do „Niezweryfikowane”
          do czasu ponownego zatwierdzenia.
        </div>
      )}

      <div className="avatar-upload-bar mb-md">
        <Avatar src={getMediaUrl(avatarMediaId)} name={titleName} size="sm" />
        <div className="flex-row">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploadingAvatar}
            onChange={handleAvatarUpload}
          />
          <button
            type="button"
            className="btn btn-sm"
            disabled={uploadingAvatar}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadingAvatar ? "Wgrywanie..." : "Wgraj logo / zdjęcie"}
          </button>
          {avatarMediaId && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onAvatarMediaIdChange("")}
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
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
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
            value={city}
            onChange={(e) => setCity(e.target.value)}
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
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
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
              value={nip}
              onChange={(e) => setNip(e.target.value)}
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
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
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
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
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
            value={serviceRadiusKm}
            onChange={(e) => setServiceRadiusKm(e.target.value)}
          />
        </div>

        <div className="field-group profile-checkbox-col">
          <label className="inline-checkbox">
            <input
              type="checkbox"
              checked={supportsShipping}
              onChange={(e) => setSupportsShipping(e.target.checked)}
            />
            <span>Wysyłam części kurierem na terenie Polski</span>
          </label>
        </div>
      </div>

      <BioField
        id="profile-bio-edit"
        value={bio}
        onChange={setBio}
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
        <button type="button" className="btn btn-sm" disabled={saving} onClick={onCancel}>
          Anuluj
        </button>
      </div>
    </form>
  );
}
