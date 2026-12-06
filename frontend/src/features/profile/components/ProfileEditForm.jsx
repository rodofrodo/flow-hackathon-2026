import { useRef, useState } from "react";
import { MAX_MEDIA_BYTES } from "../../../config/constants.js";
import { authApi, locationsApi, mediaApi } from "../../../services/api/index.js";
import { BioField, CityAutocompleteInput } from "../../../shared/ui/index.js";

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
  const [bio, setBio] = useState(user.bio || "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
              ? "Dobry początek — dopisz obsługiwane marki i zakres usług"
              : "Dobry początek — dopisz model auta lub preferowane części",
          }
        : { type: "ok", text: "✓ Czytelny opis konta" };

  const isDirty =
    displayName.trim() !== (user.display_name || "") ||
    (isBusiness && companyName.trim() !== (user.company_name || "")) ||
    (isBusiness && nip.trim() !== (user.nip || "")) ||
    city.trim() !== (user.city || "") ||
    postalCode.trim() !== (user.postal_code || "") ||
    phone.trim() !== (user.phone || "") ||
    bio.trim() !== (user.bio || "") ||
    (avatarMediaId || "") !== (user.avatar_media_id || "");

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_MEDIA_BYTES) {
      setError(`Zdjęcie profilowe nie może przekraczać ${MAX_MEDIA_BYTES / (1024 * 1024)} MB.`);
      return;
    }
    setError("");
    setUploadingAvatar(true);
    try {
      const asset = await mediaApi.uploadMedia(file);
      onAvatarMediaIdChange(asset.id);
    } catch (err) {
      setError(err.message || "Nie udało się wgrać zdjęcia.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    const cleanCity = city.trim();
    if (!cleanCity) {
      setError("Podaj istniejącą polską miejscowość.");
      return;
    }
    setSaving(true);
    try {
      const cityCheck = await locationsApi.searchPolishCities(cleanCity, 1, postalCode.trim());
      if (!cityCheck?.exact_match) {
        setError(
          cityCheck?.ambiguous
            ? "W Polsce jest kilka miejscowości o tej nazwie — wybierz wariant z województwem z listy lub podaj kod pocztowy."
            : "Podaj istniejącą polską miejscowość (np. Warszawa, Kraków, Gliwice).",
        );
        return;
      }
      const updated = await authApi.updateProfile({
        display_name: displayName.trim(),
        company_name: isBusiness ? companyName.trim() || null : null,
        nip: isBusiness ? nip.trim() || "" : null,
        city: cityCheck.canonical_city || cleanCity,
        postal_code: postalCode.trim() || null,
        phone: phone.trim() || null,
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
        <div className="alert-box alert-info">
          Uwaga: zmiana nazwy firmy lub numeru NIP cofnie status weryfikacji firmy do czasu
          ponownego zatwierdzenia.
        </div>
      )}

      <div className="profile-photo-toolbar">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={uploadingAvatar}
          onChange={handleAvatarUpload}
        />
        <div className="flex-row">
          <button
            type="button"
            className="btn btn-sm"
            disabled={uploadingAvatar}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadingAvatar
              ? "Wgrywanie..."
              : avatarMediaId
                ? "Zmień zdjęcie profilowe"
                : "Dodaj zdjęcie profilowe"}
          </button>
          {avatarMediaId && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={uploadingAvatar}
              onClick={() => onAvatarMediaIdChange("")}
            >
              Usuń zdjęcie
            </button>
          )}
        </div>
        <span className="text-xs text-subtle">JPG, PNG lub WebP • maks. 8 MB</span>
      </div>

      <div className="auth-grid-2">
        <div className="field-group">
          <label className="field-label" htmlFor="profile-display-name">
            {isBusiness ? "Osoba kontaktowa" : "Imię i nazwisko"}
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
      </div>

      {isBusiness && (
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
          <label className="field-label" htmlFor="profile-city">
            Miejscowość (domyślna dla ogłoszeń)
          </label>
          <CityAutocompleteInput
            id="profile-city"
            value={city}
            postalCode={postalCode}
            onChange={setCity}
            required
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

      <BioField
        id="profile-bio-edit"
        value={bio}
        onChange={setBio}
        statusHint={bioStatus}
      />

      <div className="profile-edit-footer">
        <button type="button" className="btn btn-sm" disabled={saving} onClick={onCancel}>
          Anuluj
        </button>
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={!isDirty || saving || uploadingAvatar}
        >
          {saving ? "Zapisywanie..." : "Zapisz zmiany"}
        </button>
      </div>
    </form>
  );
}
