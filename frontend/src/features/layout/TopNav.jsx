import { ACCOUNT_TYPE_SHORT_LABELS } from "../../config/constants.js";
import { getMediaUrl } from "../../services/api/index.js";
import { Avatar } from "../../shared/ui/index.js";

export default function TopNav({ activeTab, onSelectTab, user, myListingsCount = 0, onLogout }) {
  const tabs = [
    { id: "listings", label: "Ogłoszenia" },
    { id: "my-listings", label: `Moje ogłoszenia (${myListingsCount})` },
    { id: "create", label: "+ Dodaj ogłoszenie" },
    { id: "proposals", label: "Propozycje (Etap 3)" },
    { id: "profile", label: "Profil i warsztat" },
  ];

  const userDisplay = user ? user.company_name || user.display_name : "";

  return (
    <nav className="top-nav" aria-label="Nawigacja główna">
      <div className="top-nav-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`nav-tab ${activeTab === tab.id ? "active" : ""}`}
            aria-current={activeTab === tab.id ? "page" : undefined}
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
              {ACCOUNT_TYPE_SHORT_LABELS[user.account_type] || user.account_type}
            </span>
            <span className="inline-flex-row">
              <Avatar src={getMediaUrl(user.avatar_media_id)} name={userDisplay} size="xs" />
              <strong>{userDisplay}</strong>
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
