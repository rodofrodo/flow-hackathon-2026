import { useState } from "react";
import "./styles/index.css";
import TopNav from "./features/layout/TopNav.jsx";
import ProfileView from "./features/profile/ProfileView.jsx";
import { EmptyStateCard } from "./shared/ui/index.js";
import { useWorkspace } from "./state/workspaceContext.js";

export default function App() {
  const { user, setUser, loadingSession, logout } = useWorkspace();
  const [activeTab, setActiveTab] = useState("profile");

  async function handleLogout() {
    await logout();
  }

  function handleAuthSuccess(loggedUser) {
    setUser(loggedUser);
    setActiveTab("profile");
  }

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="app-header">
          <div>
            <h1 className="app-title">AutoCore — Wymiana Części, Rdzeni i Usług</h1>
            <p className="app-subtitle">
              Platforma B2B dla warsztatów i zakładów regeneracji z furtką C2B/C2C w Polsce.
            </p>
          </div>
        </header>

        <TopNav activeTab={activeTab} onSelectTab={setActiveTab} user={user} onLogout={handleLogout} />

        <div key={activeTab} className="view-transition">
          {loadingSession ? (
            <div className="profile-card">Przywracanie sesji użytkownika...</div>
          ) : activeTab === "profile" ? (
            <ProfileView
              key={user?.id || "guest"}
              user={user}
              onAuthSuccess={handleAuthSuccess}
              onLogout={handleLogout}
              onProfileUpdated={setUser}
            />
          ) : activeTab === "listings" ? (
            <EmptyStateCard
              title="Moduł ogłoszeń motoryzacyjnych (Etap 1 i 2)"
              description="W Etapie 1 dodamy ogłoszenia rdzeni, sprawnych części i usług wraz z numerami OEM, checklistą stanu oraz zdjęciami, a w Etapie 2 wyszukiwarkę i dopasowania."
              actionLabel="Przejdź do profilu i konta"
              onAction={() => setActiveTab("profile")}
            />
          ) : (
            <EmptyStateCard
              title="Moduł propozycji wymiany i zaufania (Etap 3)"
              description="W Etapie 3 uruchomimy składanie propozycji wymiany z dopłatą w PLN, wątek ustaleń, obustronne potwierdzanie transakcji oraz oceny."
              actionLabel="Przejdź do profilu i konta"
              onAction={() => setActiveTab("profile")}
            />
          )}
        </div>
      </div>
    </div>
  );
}
