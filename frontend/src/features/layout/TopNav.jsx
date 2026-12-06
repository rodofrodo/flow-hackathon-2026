export default function TopNav({
  activeTab,
  isViewingDetail = false,
  unreadProposalsCount = 0,
  onSelectTab,
  user,
}) {
  const tabs = [
    { id: "listings", label: "Ogłoszenia", requiresAuth: false },
    { id: "my-listings", label: "Moje ogłoszenia", requiresAuth: true },
    { id: "create", label: "Dodaj ogłoszenie", requiresAuth: true },
    { id: "proposals", label: "Propozycje", requiresAuth: true },
  ];

  const userDisplay = user ? user.company_name || user.display_name : "";

  return (
    <header className="top-nav-bar">
      <nav className="top-nav" aria-label="Nawigacja główna">
        <button
          type="button"
          className="top-nav-brand"
          onClick={() => onSelectTab("listings")}
        >
          AutoCore
        </button>

        <div className="top-nav-tabs">
          {tabs.map((tab) => {
            const isDisabled = !user && tab.requiresAuth;
            const isActive = !isViewingDetail && !isDisabled && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={isDisabled}
                title={isDisabled ? "Zaloguj się, aby skorzystać z tej sekcji" : undefined}
                className={`nav-tab ${isActive ? "active" : ""} ${isDisabled ? "is-disabled" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  if (!isDisabled) onSelectTab(tab.id);
                }}
              >
                {tab.label}
                {tab.id === "proposals" && unreadProposalsCount > 0 && (
                  <span
                    className="nav-notif-dot"
                    aria-label={`Nowe aktualizacje: ${unreadProposalsCount}`}
                    title={`Nowe aktualizacje w propozycjach (${unreadProposalsCount})`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="top-nav-user">
          <button
            type="button"
            className={`top-nav-profile-pill ${!isViewingDetail && activeTab === "profile" ? "active" : ""}`}
            title={user ? `Zalogowano jako: ${userDisplay}` : "Zaloguj się lub załóż konto"}
            onClick={() => onSelectTab("profile")}
          >
            {user ? "Profil" : "Zaloguj się"}
          </button>
        </div>
      </nav>
    </header>
  );
}
