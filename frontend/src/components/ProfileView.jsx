import AuthPanel from "./AuthPanel";
import SkillsManager from "./SkillsManager";

export default function ProfileView({ user, onAuthSuccess, onLogout, onSkillsSaved }) {
  if (!user) {
    return <AuthPanel onAuthSuccess={onAuthSuccess} />;
  }

  return (
    <div>
      <section className="panel-card">
        <div className="panel-card-header">
          <div>
            <h2>Profil użytkownika</h2>
            <p className="app-subtitle">
              {user.name}
              {user.username ? ` (@${user.username})` : ""} • {user.email} • 📍{" "}
              {user.location?.label || "Lokalizacja ustawiona"} • ★ {user.reputation_score ?? 5.0}
            </p>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            {user.is_verified_farmer && (
              <span className="pill-badge pill-green">🌾 Zweryfikowany rolnik</span>
            )}
            <button type="button" className="btn btn-sm" onClick={onLogout}>
              Wyloguj się
            </button>
          </div>
        </div>
      </section>

      <SkillsManager onSkillsSaved={onSkillsSaved} />
    </div>
  );
}
