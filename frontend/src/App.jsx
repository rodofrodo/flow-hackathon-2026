import { useState } from "react";
import "./styles/index.css";
import TopNav from "./features/layout/TopNav.jsx";
import CreateListingView from "./features/listings/CreateListingView.jsx";
import ListingDetailView from "./features/listings/ListingDetailView.jsx";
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

  function handleSelectTab(tabId) {
    setDetailListing(null);
    setActiveTab(tabId);
  }

  async function handleLogout() {
    setDetailListing(null);
    await logout();
  }

  async function handleAuthSuccess(loggedUser) {
    setDetailListing(null);
    await refreshWorkspace(loggedUser);
    setActiveTab("profile");
  }

  function handleProposeIntent(listing) {
    if (!user) {
      setDetailListing(null);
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
          onSelectTab={handleSelectTab}
          user={user}
          myListingsCount={myListings.length}
          onLogout={handleLogout}
        />

        <div key={detailListing ? `detail-${detailListing.id}` : activeTab} className="view-transition">
          {loadingSession ? (
            <div className="profile-card">Przywracanie sesji użytkownika...</div>
          ) : detailListing ? (
            <ListingDetailView
              key={detailListing.id}
              listing={detailListing}
              myListings={myListings}
              currentUserId={user?.id ?? null}
              onBack={() => setDetailListing(null)}
              onOpenAuthor={(authorId) => setPublicProfileUserId(authorId)}
              onPropose={handleProposeIntent}
              onManageListing={() => handleSelectTab("my-listings")}
            />
          ) : activeTab === "listings" ? (
            <ListingsFeedView
              onOpenDetail={setDetailListing}
              onOpenAuthor={setPublicProfileUserId}
              onGoToCreate={() => handleSelectTab("create")}
              onRequireAuth={() => handleSelectTab("profile")}
            />
          ) : activeTab === "my-listings" ? (
            <MyListingsView
              user={user}
              myListings={myListings}
              onRequireAuth={() => handleSelectTab("profile")}
              onGoToCreate={() => handleSelectTab("create")}
              onDataChanged={refreshMyListings}
              onOpenDetail={setDetailListing}
            />
          ) : activeTab === "create" ? (
            <CreateListingView
              user={user}
              onRequireAuth={() => handleSelectTab("profile")}
              onListingCreated={async () => {
                await refreshMyListings();
                handleSelectTab("my-listings");
              }}
            />
          ) : activeTab === "proposals" ? (
            <ProposalsView
              user={user}
              myListings={myListings}
              myCapabilities={myCapabilities}
              onRequireAuth={() => handleSelectTab("profile")}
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

        {proposeListing && (
          <ProposeExchangeModal
            key={proposeListing.id}
            listing={proposeListing}
            myListings={myListings}
            myCapabilities={myCapabilities}
            onClose={() => setProposeListing(null)}
            onSuccess={() => {
              setProposeListing(null);
              handleSelectTab("proposals");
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
