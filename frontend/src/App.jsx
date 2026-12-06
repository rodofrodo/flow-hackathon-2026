import { useState } from "react";
import "./styles/index.css";
import TopNav from "./features/layout/TopNav.jsx";
import CreateListingView from "./features/listings/CreateListingView.jsx";
import EditListingModal from "./features/listings/EditListingModal.jsx";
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
    unreadProposalsCount,
    loadingSession,
    refreshWorkspace,
    refreshMyListings,
    refreshProposals,
    markProposalSeen,
    logout,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState("listings");
  const [proposalsBox, setProposalsBox] = useState("all");
  const [detailListing, setDetailListing] = useState(null);
  const [editingListing, setEditingListing] = useState(null);
  const [proposeListing, setProposeListing] = useState(null);
  const [publicProfileUserId, setPublicProfileUserId] = useState(null);
  const [feedPreset, setFeedPreset] = useState(null);
  const [createVehiclePreset, setCreateVehiclePreset] = useState(null);

  function handleSelectTab(tabId) {
    setDetailListing(null);
    setEditingListing(null);
    if (tabId !== "create") {
      setCreateVehiclePreset(null);
    }
    setActiveTab(tabId);
  }

  function handleSearchForVehicle(vehicle) {
    setDetailListing(null);
    setFeedPreset({
      vehicleMakeId: vehicle?.vehicle_make?.id ? String(vehicle.vehicle_make.id) : "",
      year: vehicle?.year ? String(vehicle.year) : "",
      token: Date.now(),
    });
    setActiveTab("listings");
  }

  function handleCreateListingForVehicle(vehicle) {
    setDetailListing(null);
    setCreateVehiclePreset({
      vehicle,
      token: Date.now(),
    });
    setActiveTab("create");
  }

  async function handleLogout() {
    setDetailListing(null);
    setEditingListing(null);
    setFeedPreset(null);
    setCreateVehiclePreset(null);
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

  const isFeedView = !loadingSession && !detailListing && activeTab === "listings";
  const isDetailView = !loadingSession && Boolean(detailListing);
  const isProposalsView = !loadingSession && !detailListing && activeTab === "proposals";

  return (
    <div className="app-shell">
      <TopNav
        activeTab={activeTab}
        isViewingDetail={Boolean(detailListing)}
        unreadProposalsCount={unreadProposalsCount}
        onSelectTab={handleSelectTab}
        user={user}
      />

      <div
        className={`app-container ${isFeedView ? "app-container-feed" : ""} ${isDetailView ? "app-container-detail" : ""} ${isProposalsView ? "app-container-proposals" : ""}`}
      >
        <div key={detailListing ? `detail-${detailListing.id}` : activeTab} className="view-transition">
          {loadingSession ? (
            <div className="profile-card">Przywracanie sesji użytkownika...</div>
          ) : detailListing ? (
            <ListingDetailView
              key={detailListing.id}
              listing={detailListing}
              myListings={myListings}
              currentUserId={user?.id ?? null}
              currentUser={user}
              hasOpenModal={Boolean(editingListing || proposeListing || publicProfileUserId !== null)}
              onBack={() => setDetailListing(null)}
              onOpenAuthor={(authorId) => setPublicProfileUserId(authorId)}
              onPropose={handleProposeIntent}
              onEditListing={(target) => setEditingListing(target)}
              onManageListing={() => handleSelectTab("my-listings")}
            />
          ) : activeTab === "listings" ? (
            <ListingsFeedView
              key={feedPreset ? `feed-${feedPreset.token}` : "feed-default"}
              initialFilterPreset={feedPreset}
              onClearPreset={() => setFeedPreset(null)}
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
              key={createVehiclePreset ? `create-${createVehiclePreset.token}` : "create-default"}
              user={user}
              initialVehiclePreset={createVehiclePreset?.vehicle || null}
              onRequireAuth={() => handleSelectTab("profile")}
              onListingCreated={async () => {
                setCreateVehiclePreset(null);
                await refreshMyListings();
                handleSelectTab("my-listings");
              }}
            />
          ) : activeTab === "proposals" ? (
            <ProposalsView
              user={user}
              myListings={myListings}
              myCapabilities={myCapabilities}
              activeBox={proposalsBox}
              onBoxChange={setProposalsBox}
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
              onSearchForVehicle={handleSearchForVehicle}
              onCreateListingForVehicle={handleCreateListingForVehicle}
            />
          )}
        </div>

        {editingListing && user && (
          <EditListingModal
            key={editingListing.id}
            listing={editingListing}
            user={user}
            onClose={() => setEditingListing(null)}
            onSaved={async (updated) => {
              setEditingListing(null);
              setDetailListing((prev) =>
                prev && prev.id === updated.id ? { ...prev, ...updated } : prev,
              );
              await refreshMyListings();
            }}
          />
        )}

        {proposeListing && (
          <ProposeExchangeModal
            key={proposeListing.id}
            listing={proposeListing}
            myListings={myListings}
            myCapabilities={myCapabilities}
            onClose={() => setProposeListing(null)}
            onSuccess={(created) => {
              markProposalSeen(created);
              refreshProposals({ silent: true });
              setProposeListing(null);
              setProposalsBox("sent");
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
