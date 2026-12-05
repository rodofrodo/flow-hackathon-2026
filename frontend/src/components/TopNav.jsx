import { IS_MOCK_MODE } from "../services/apiClient";

export default function TopNav({
  activeTab,
  onSelectTab,
  user,
  matchesCount,
  onLogout,
}) {
  const tabs = [
    { id: "feed", label: "Feed i dopasowania" },
    { id: "create", label: "+ Dodaj ogłoszenie" },
    { id: "profile", label: "Profil i umiejętności" },
    { id: "matches", label: `Moje propozycje (${matchesCount})` },
  ];

  return (
    <nav className="top-nav" aria-label="Nawigacja główna">
      <div className="top-nav-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`nav-tab ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => onSelectTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="top-nav-user">
        {IS_MOCK_MODE && <span className="pill-badge pill-amber">Tryb mock API</span>}
        {user ? (
          <>
            <span>
              👤 <strong>{user.name || user.email}</strong>
            </span>
            <button type="button" className="btn btn-sm" onClick={onLogout}>
              Wyloguj
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onSelectTab("profile")}
          >
            Zaloguj / Rejestracja
          </button>
        )}
      </div>
    </nav>
  );
}
