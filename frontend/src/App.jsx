import { useState } from "react";
import "./styles/index.css";
import TopNav from "./features/layout/TopNav.jsx";
import CreateListingView from "./features/listings/CreateListingView.jsx";
import ListingDetailModal from "./features/listings/ListingDetailModal.jsx";
import ListingsFeedView from "./features/listings/ListingsFeedView.jsx";
import MyListingsView from "./features/listings/MyListingsView.jsx";
import ProfileView from "./features/profile/ProfileView.jsx";
import PublicProfileModal from "./features/profile/PublicProfileModal.jsx";
import { EmptyStateCard } from "./shared/ui/index.js";
import { useWorkspace } from "./state/workspaceContext.js";

export default function App() {
  const { user, setUser, myListings, loadingSession, refreshWorkspace, refreshMyListings, logout } =
    useWorkspace();

  const [activeTab, setActiveTab] = useState("listings");
  const [detailListing, setDetailListing] = useState(null);
  const [publicProfileUserId, setPublicProfileUserId] = useState(null);

  async function handleLogout() {
    await logout();
  }

  async function handleAuthSuccess(loggedUser) {
    await refreshWorkspace(loggedUser);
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

        <TopNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          user={user}
          myListingsCount={myListings.length}
          onLogout={handleLogout}
        />

        <div key={activeTab} className="view-transition">
          {loadingSession ? (
            <div className="profile-card">Przywracanie sesji użytkownika...</div>
          ) : activeTab === "listings" ? (
            <ListingsFeedView
              onOpenDetail={setDetailListing}
              onOpenAuthor={setPublicProfileUserId}
              onManageListings={() => setActiveTab("my-listings")}
              onGoToCreate={() => setActiveTab("create")}
              onRequireAuth={() => setActiveTab("profile")}
            />
          ) : activeTab === "my-listings" ? (
            <MyListingsView
              user={user}
              myListings={myListings}
              onRequireAuth={() => setActiveTab("profile")}
              onGoToCreate={() => setActiveTab("create")}
              onDataChanged={refreshMyListings}
              onOpenDetail={setDetailListing}
            />
          ) : activeTab === "create" ? (
            <CreateListingView
              user={user}
              onRequireAuth={() => setActiveTab("profile")}
              onListingCreated={async () => {
                await refreshMyListings();
                setActiveTab("my-listings");
              }}
            />
          ) : activeTab === "profile" ? (
            <ProfileView
              key={user?.id || "guest"}
              user={user}
              onAuthSuccess={handleAuthSuccess}
              onLogout={handleLogout}
              onProfileUpdated={setUser}
            />
          ) : (
            <EmptyStateCard
              title="Moduł propozycji wymiany i zaufania (Etap 3)"
              description="W Etapie 3 uruchomimy składanie propozycji wymiany z dopłatą w PLN, wątek ustaleń, obustronne potwierdzanie transakcji oraz oceny."
              actionLabel="Wróć do ogłoszeń"
              onAction={() => setActiveTab("listings")}
            />
          )}
        </div>

        {detailListing && (
          <ListingDetailModal
            key={detailListing.id}
            listing={detailListing}
            myListings={myListings}
            onClose={() => setDetailListing(null)}
            onOpenAuthor={(authorId) => {
              setDetailListing(null);
              setPublicProfileUserId(authorId);
            }}
          />
        )}

        {publicProfileUserId !== null && (
          <PublicProfileModal
            key={publicProfileUserId}
            userId={publicProfileUserId}
            onClose={() => setPublicProfileUserId(null)}
          />
        )}
      </div>
    </div>
  );
}
