import { useRef, useState } from "react";
import { authApi } from "../services/api";
import AuthPanel from "./AuthPanel";
import SkillsManager from "./SkillsManager";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function getInitials(name, username) {
  const source = (name || username || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function ProfileView({
  user,
  onAuthSuccess,
  onLogout,
  onSkillsSaved,
  onProfileUpdated,
  onStartTutorial,
}) {
  const [editingProfile, setEditingProfile] = useState(false);
  const [bioDraft, setBioDraft] = useState("");
  const [avatarDraft, setAvatarDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  if (!user) {
    return <AuthPanel onAuthSuccess={onAuthSuccess} />;
  }

  const initials = getInitials(user.name, user.username);

  function openEdit() {
    setBioDraft(user.bio || "");
    setAvatarDraft(user.avatar_url || "");
    setError("");
    setEditingProfile(true);
  }

  function handleAvatarPick(e) {
    setError("");
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Wybierz plik graficzny (PNG, JPG, WebP).");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Zdjęcie nie może przekraczać 2 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarDraft(reader.result);
      }
    };
    reader.onerror = () => {
      setError("Nie udało się odczytać zdjęcia.");
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const updated = await authApi.updateProfile({
        bio: bioDraft.trim(),
        avatar_url: avatarDraft,
      });
      setEditingProfile(false);
      if (onProfileUpdated) {
        onProfileUpdated(updated);
      }
    } catch (err) {
      setError(err.message || "Nie udało się zapisać zmian profilu.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <section className="panel-card">
        <div className="panel-card-header">
          <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.name} className="avatar-circle-sm" />
            ) : (
              <div className="avatar-circle-sm avatar-initials">{initials}</div>
            )}

            <div>
              <h2>Profil użytkownika</h2>
              <p className="app-subtitle">
                {user.name}
                {user.username ? ` (@${user.username})` : ""} • {user.email} • 📍{" "}
                {user.location?.label || "Lokalizacja ustawiona"} • ★ {user.reputation_score ?? 5.0}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            {!editingProfile && (
              <button type="button" className="btn btn-sm" onClick={openEdit}>
                Edytuj opis i zdjęcie
              </button>
            )}
            {onStartTutorial && (
              <button type="button" className="btn btn-sm" onClick={onStartTutorial}>
                Samouczek profilu
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={onLogout}>
              Wyloguj się
            </button>
          </div>
        </div>

        {!editingProfile ? (
          <div className="profile-bio-box">
            {user.bio ? (
              user.bio
            ) : (
              <span style={{ color: "#64748b" }}>
                Nie dodałeś jeszcze opisu profilu. Kliknij „Edytuj opis i zdjęcie”, aby napisać
                kilka słów o sobie.
              </span>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} style={{ marginTop: "12px" }}>
            {error && <div className="alert-box alert-error">{error}</div>}

            <div className="wizard-avatar-row">
              {avatarDraft ? (
                <img src={avatarDraft} alt="Podgląd awatara" className="avatar-circle" />
              ) : (
                <div className="avatar-circle avatar-initials">{initials}</div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={handleAvatarPick}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    📷 {avatarDraft ? "Zmień zdjęcie" : "Wybierz zdjęcie"}
                  </button>
                  {avatarDraft && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setAvatarDraft("")}
                    >
                      Usuń zdjęcie
                    </button>
                  )}
                </div>
                <span style={{ fontSize: "12px", color: "#64748b" }}>
                  PNG, JPG lub WebP do 2 MB.
                </span>
              </div>
            </div>

            <div className="field-group">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label className="field-label" htmlFor="profile-bio-edit">
                  Opis profilu
                </label>
                <span style={{ fontSize: "12px", color: "#64748b" }}>{bioDraft.length} / 280</span>
              </div>
              <textarea
                id="profile-bio-edit"
                className="field-textarea"
                maxLength={280}
                placeholder="Napisz czym się zajmujesz i czego szukasz na platformie..."
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
              />
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? "Zapisywanie..." : "Zapisz opis i zdjęcie"}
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
        )}
      </section>

      <SkillsManager onSkillsSaved={onSkillsSaved} />
    </div>
  );
}
