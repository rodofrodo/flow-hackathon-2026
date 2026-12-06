import { useState } from "react";
import "./styles/index.css";
import TopNav from "./features/layout/TopNav.jsx";
import CreateListingView from "./features/listings/CreateListingView.jsx";
import ListingDetailModal from "./features/listings/ListingDetailModal.jsx";
import ListingsFeedView from "./features/listings/ListingsFeedView.jsx";
import MyListingsView from "./features/listings/MyListingsView.jsx";
import ProfileView from "./features/profile/ProfileView.jsx";
import PublicProfileModal from "./features/profile/PublicProfileModal.jsx";
import ProposalsView from "./features/proposals/ProposalsView.jsx";
import ProposeExchangeModal from "./features/proposals/ProposeExchangeModal.jsx";
import { useWorkspace } from "./state/workspaceContext.js";

export default function App() {
  const {
    user,
    setUser,
    myCapabilities,
    myListings,
    loadingSession,
    refreshWorkspace,
    refreshMyListings,
    logout,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState("listings");
  const [detailListing, setDetailListing] = useState(null);
  const [proposeListing, setProposeListing] = useState(null);
  const [publicProfileUserId, setPublicProfileUserId] = useState(null);

  async function handleLogout() {
    await logout();
  }

  async function handleAuthSuccess(loggedUser) {
    await refreshWorkspace(loggedUser);
    setActiveTab("profile");
  }

  function handleProposeIntent(listing) {
    setDetailListing(null);
    if (!user) {
      setActiveTab("profile");
      return;
    }
    setProposeListing(listing);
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
              onPropose={handleProposeIntent}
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
          ) : activeTab === "proposals" ? (
            <ProposalsView
              user={user}
              myListings={myListings}
              myCapabilities={myCapabilities}
              onRequireAuth={() => setActiveTab("profile")}
              onOpenAuthor={setPublicProfileUserId}
              onTrustChanged={() => refreshWorkspace()}
            />
          ) : (
            <ProfileView
              key={user?.id || "guest"}
              user={user}
              onAuthSuccess={handleAuthSuccess}
              onLogout={handleLogout}
              onProfileUpdated={setUser}
            />
          )}
        </div>

        {detailListing && (
          <ListingDetailModal
            key={detailListing.id}
            listing={detailListing}
            myListings={myListings}
            currentUserId={user?.id ?? null}
            onClose={() => setDetailListing(null)}
            onOpenAuthor={(authorId) => {
              setDetailListing(null);
              setPublicProfileUserId(authorId);
            }}
            onPropose={handleProposeIntent}
          />
        )}

        {proposeListing && (
          <ProposeExchangeModal
            key={proposeListing.id}
            listing={proposeListing}
            myListings={myListings}
            myCapabilities={myCapabilities}
            onClose={() => setProposeListing(null)}
            onSuccess={() => {
              setProposeListing(null);
              setActiveTab("proposals");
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
