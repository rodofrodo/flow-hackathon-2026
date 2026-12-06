export default function TopNav({
  activeTab,
  isViewingDetail = false,
  onSelectTab,
  user,
  myListingsCount = 0,
}) {
  const tabs = [
    { id: "listings", label: "Ogłoszenia" },
    { id: "my-listings", label: `Moje ogłoszenia (${myListingsCount})` },
    { id: "create", label: "+ Dodaj ogłoszenie" },
    { id: "proposals", label: "Propozycje" },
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
            const isActive = !isViewingDetail && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`nav-tab ${isActive ? "active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={() => onSelectTab(tab.id)}
              >
                {tab.label}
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
