import { Avatar } from "../../shared/ui/index.js";

export default function TopNav({
  activeTab,
  onSelectTab,
  user,
  matchesCount,
  acceptedSentCount = 0,
  myListingsCount = 0,
  incomingPendingCount = 0,
  onLogout,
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
        <span className="pill-badge pill-green">Serwer aktywny</span>
        {user ? (
          <>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
              <Avatar src={user.avatar_url} name={user.name} username={user.username} size="xs" />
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
