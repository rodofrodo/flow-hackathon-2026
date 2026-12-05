import { ACCOUNT_TYPE_LABELS } from "../../config/constants.js";
import { Avatar } from "../../shared/ui/index.js";

export default function TopNav({ activeTab, onSelectTab, user, onLogout }) {
  const tabs = [
    { id: "listings", label: "Ogłoszenia (Etap 1)" },
    { id: "proposals", label: "Propozycje (Etap 3)" },
    { id: "profile", label: "Profil i konto" },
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
          </button>
        ))}
      </div>

      <div className="top-nav-user">
        {user ? (
          <>
            <span className="pill-badge pill-blue">
              {ACCOUNT_TYPE_LABELS[user.account_type] || user.account_type}
            </span>
            <span className="inline-flex-row">
              <Avatar name={user.company_name || user.display_name} size="xs" />
              <strong>{user.company_name || user.display_name}</strong>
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
