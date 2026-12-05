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
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  if (!user) {
    return <AuthPanel onAuthSuccess={onAuthSuccess} />;
  }

  const initials = getInitials(user.name, user.username);
  const trimmedDraftLen = bioDraft.trim().length;
  const bioPercent = Math.min(100, Math.round((trimmedDraftLen / 120) * 100));
  const bioStatus =
    trimmedDraftLen === 0
      ? { type: "neutral", text: "Dodaj krótki opis, żeby inni wiedzieli w czym pomagasz" }
      : trimmedDraftLen < 30
        ? { type: "warn", text: "Dobry początek — możesz dopisać czego szukasz" }
        : { type: "ok", text: "✓ Świetny, czytelny opis profilu" };

  function openEdit() {
    setBioDraft(user.bio || "");
    setAvatarDraft(user.avatar_url || "");
    setError("");
    setEditingProfile(true);
  }

  function processAvatarFile(file) {
    setError("");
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

  function handleAvatarPick(e) {
    processAvatarFile(e.target.files?.[0]);
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    processAvatarFile(e.dataTransfer.files?.[0]);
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
      <section className="profile-card">
        <div className="profile-hero">
          <div className="profile-identity">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.name} className="avatar-circle-md" />
            ) : (
              <div className="avatar-circle-md avatar-initials">{initials}</div>
            )}

            <div>
              <div className="profile-name-row">
                <h2 className="profile-name">{user.name || "Użytkownik"}</h2>
                <span className="level-badge" title={`Łącznie ${user.xp ?? user.points ?? 0} XP`}>
                  Lvl {user.level ?? 1}
                </span>
                {user.username && <span className="profile-handle">@{user.username}</span>}
              </div>

              <div className="profile-meta-pills">
                <span className="profile-meta-pill">
                  📍 {user.location?.label || "Lokalizacja ustawiona"}
                </span>
                <span className="profile-meta-pill">★ {user.reputation_score ?? 5.0}</span>
                <span className="profile-meta-pill">🏆 {user.xp ?? user.points ?? 0} XP</span>
                <span className="profile-meta-pill">✉ {user.email}</span>
              </div>
            </div>
          </div>

          <div className="profile-actions">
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
              Wyloguj
            </button>
          </div>
        </div>

        <div className="level-progress-card">
          <div className="level-progress-header">
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span className="level-badge">Lvl {user.level ?? 1}</span>
              <strong style={{ fontSize: "14px", color: "#0f172a" }}>
                Postęp do poziomu {(user.level ?? 1) + 1}
              </strong>
            </div>
            <span className="pill-badge pill-blue">
              {user.xp_in_level ?? 0} / {user.xp_needed_for_next ?? 100} XP (
              {user.level_progress_percent ?? 0}%)
            </span>
          </div>
          <div
            className="level-progress-track"
            role="progressbar"
            aria-valuenow={user.level_progress_percent ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Postęp poziomu konta"
          >
            <div
              className="level-progress-fill"
              style={{ width: `${user.level_progress_percent ?? 0}%` }}
            />
          </div>
          <div className="level-progress-meta">
            <span>
              Brakuje{" "}
              <strong>
                {Math.max(
                  0,
                  (user.xp_needed_for_next ?? 100) - (user.xp_in_level ?? 0),
                )}{" "}
                XP
              </strong>{" "}
              do kolejnego poziomu (każdy kolejny poziom wymaga +50 XP więcej).
            </span>
            <span>+25 XP ogłoszenie · +50 XP zakończenie · +75 XP wymiana</span>
          </div>
        </div>

        <div style={{ marginTop: "16px" }}>
          {!editingProfile && (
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
          )}

          <div className={`collapse-reveal ${editingProfile ? "open" : ""}`}>
            <div className="collapse-reveal-inner">
              <form onSubmit={handleSaveProfile} style={{ paddingTop: "6px" }}>
                {error && <div className="alert-box alert-error">{error}</div>}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={handleAvatarPick}
                />

                <div
                  className={`avatar-dropzone ${isDragging ? "dragging" : ""}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                >
                  {avatarDraft ? (
                    <img src={avatarDraft} alt="Podgląd awatara" className="avatar-circle" />
                  ) : (
                    <div className="avatar-circle avatar-initials">{initials}</div>
                  )}

                  <div style={{ flex: "1 1 200px" }}>
                    <div style={{ fontWeight: 700, fontSize: "14px", marginBottom: "4px" }}>
                      {isDragging
                        ? "Upuść zdjęcie tutaj..."
                        : avatarDraft
                          ? "✓ Zdjęcie profilowe gotowe"
                          : "Przeciągnij zdjęcie tutaj lub kliknij"}
                    </div>
                    <div style={{ fontSize: "12px", color: "#475569", marginBottom: "8px" }}>
                      PNG, JPG lub WebP do 2 MB
                    </div>
                    <div
                      style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        📷 {avatarDraft ? "Zmień plik" : "Wybierz z dysku"}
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
                  </div>
                </div>

                <div className="field-group">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <label className="field-label" htmlFor="profile-bio-edit">
                      Opis profilu
                    </label>
                    <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
                      {bioDraft.length} / 280
                    </span>
                  </div>
                  <textarea
                    id="profile-bio-edit"
                    className="field-textarea"
                    maxLength={280}
                    placeholder="Napisz czym się zajmujesz i czego szukasz na platformie..."
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                  />
                  <div className="bio-meter-track" aria-hidden="true">
                    <div
                      className={`bio-meter-fill ${trimmedDraftLen >= 30 ? "good" : ""}`}
                      style={{ width: `${bioPercent}%` }}
                    />
                  </div>
                  <div className="field-hint-row">
                    <span className={`hint-pill hint-${bioStatus.type}`}>{bioStatus.text}</span>
                  </div>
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
            </div>
          </div>
        </div>
      </section>

      <SkillsManager onSkillsSaved={onSkillsSaved} />
    </div>
  );
}
