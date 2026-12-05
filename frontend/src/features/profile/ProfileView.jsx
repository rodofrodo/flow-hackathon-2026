import { useState } from "react";
import { authApi } from "../../services/api/index.js";
import { Avatar, AvatarDropzone, BioField, CollapseReveal } from "../../shared/ui/index.js";
import AuthPanel from "../auth/AuthPanel.jsx";
import SkillsManager from "./SkillsManager.jsx";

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

  if (!user) {
    return <AuthPanel onAuthSuccess={onAuthSuccess} />;
  }

  const trimmedDraftLen = bioDraft.trim().length;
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
            <Avatar src={user.avatar_url} name={user.name} username={user.username} size="md" />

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
            <div className="flex-row flex-center">
              <span className="level-badge">Lvl {user.level ?? 1}</span>
              <strong className="text-sm">Postęp do poziomu {(user.level ?? 1) + 1}</strong>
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

        <div className="mt-md">
          {!editingProfile && (
            <div className="profile-bio-box">
              {user.bio ? (
                user.bio
              ) : (
                <span className="text-subtle">
                  Nie dodałeś jeszcze opisu profilu. Kliknij „Edytuj opis i zdjęcie”, aby napisać
                  kilka słów o sobie.
                </span>
              )}
            </div>
          )}

          <CollapseReveal open={editingProfile}>
            <form onSubmit={handleSaveProfile} style={{ paddingTop: "6px" }}>
              {error && <div className="alert-box alert-error">{error}</div>}

              <AvatarDropzone
                avatarUrl={avatarDraft}
                name={user.name}
                username={user.username}
                onChange={setAvatarDraft}
                onError={setError}
              />

              <BioField
                id="profile-bio-edit"
                value={bioDraft}
                onChange={setBioDraft}
                statusHint={bioStatus}
              />

              <div className="flex-row">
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
          </CollapseReveal>
        </div>
      </section>

      <SkillsManager onSkillsSaved={onSkillsSaved} />
    </div>
  );
}
