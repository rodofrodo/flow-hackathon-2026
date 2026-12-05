const MODE_BADGE = {
  mock: { label: "Tryb demo", className: "pill-amber" },
  "fallback-mock": { label: "Tryb demo (offline)", className: "pill-amber" },
  live: { label: "Serwer aktywny", className: "pill-green" },
};

function getInitials(name, username) {
  const source = (name || username || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function TopNav({
  activeTab,
  onSelectTab,
  user,
  matchesCount,
  acceptedSentCount = 0,
  myListingsCount = 0,
  incomingPendingCount = 0,
  onLogout,
  apiMode = "mock",
  onResetDemo,
}) {
  const tabs = [
    { id: "feed", label: "Ogłoszenia" },
    {
      id: "my-listings",
      label: `Moje ogłoszenia (${myListingsCount})`,
      badgeCount: incomingPendingCount,
      badgeTone: "alert",
    },
    { id: "create", label: "+ Dodaj ogłoszenie" },
    { id: "profile", label: "Profil i umiejętności" },
    {
      id: "matches",
      label: `Wysłane propozycje (${matchesCount})`,
      badgeCount: acceptedSentCount,
      badgeTone: "success",
    },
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
            <span>{tab.label}</span>
            {tab.badgeCount > 0 && (
              <span
                className={tab.badgeTone === "success" ? "nav-badge-success" : "nav-badge-alert"}
                title={
                  tab.badgeTone === "success"
                    ? "Zaakceptowane propozycje wymiany"
                    : "Oczekujące propozycje do rozpatrzenia"
                }
              >
                {tab.badgeTone === "success" ? `✓ ${tab.badgeCount}` : `+${tab.badgeCount}`}
              </span>
            )}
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
            Resetuj demo
          </button>
        )}
        {user ? (
          <>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
              {user.avatar_url ? (
                <img src={user.avatar_url} alt={user.name} className="avatar-circle-xs" />
              ) : (
                <span className="avatar-circle-xs avatar-initials">
                  {getInitials(user.name, user.username)}
                </span>
              )}
              <strong>{user.name || user.email}</strong>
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
