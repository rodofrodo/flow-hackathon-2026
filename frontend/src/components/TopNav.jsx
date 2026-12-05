const MODE_BADGE = {
  mock: { label: "Tryb mock API", className: "pill-amber" },
  "fallback-mock": { label: "Tryb demo (brak backendu)", className: "pill-amber" },
  live: { label: "Live API", className: "pill-green" },
};

export default function TopNav({
  activeTab,
  onSelectTab,
  user,
  matchesCount,
  onLogout,
  apiMode = "mock",
  onResetDemo,
}) {
  const tabs = [
    { id: "feed", label: "Feed i dopasowania" },
    { id: "create", label: "+ Dodaj ogłoszenie" },
    { id: "profile", label: "Profil i umiejętności" },
    { id: "matches", label: `Moje propozycje (${matchesCount})` },
  ];

  const badge = MODE_BADGE[apiMode] || MODE_BADGE.mock;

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
        <span className={`pill-badge ${badge.className}`}>{badge.label}</span>
        {apiMode !== "live" && onResetDemo && (
          <button
            type="button"
            className="btn btn-sm"
            title="Przywróć domyślne dane demonstracyjne"
            onClick={onResetDemo}
          >
            Reset demo
          </button>
        )}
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
