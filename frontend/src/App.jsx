import { useState } from "react";
import "./styles/index.css";
import TopNav from "./features/layout/TopNav.jsx";
import CreateListingForm from "./features/listings/CreateListingForm.jsx";
import FeedView from "./features/listings/FeedView.jsx";
import MyListingsView from "./features/listings/MyListingsView.jsx";
import MatchesList from "./features/matches/MatchesList.jsx";
import ProposeExchangeModal from "./features/matches/ProposeExchangeModal.jsx";
import OnboardingWizard from "./features/profile/OnboardingWizard.jsx";
import ProfileView from "./features/profile/ProfileView.jsx";
import { useWorkspace } from "./state/workspaceContext.js";

export default function App() {
  const {
    user,
    setUser,
    listings,
    myListings,
    matches,
    incomingMatches,
    incomingPendingCount,
    acceptedSentCount,
    refreshWorkspace,
    logout,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState("feed");
  const [proposalTarget, setProposalTarget] = useState(null);
  const [feedNotice, setFeedNotice] = useState("");
  const [showOnboarding, setShowOnboarding] = useState(false);

  async function handleLogout() {
    setShowOnboarding(false);
    await logout();
  }

  async function handleAuthSuccess(loggedUser, meta = {}) {
    setUser(loggedUser);
    if (meta.isNewUser) {
      setShowOnboarding(true);
    }
    await refreshWorkspace();
  }

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="app-header">
          <div>
            <h1 className="app-title">Lokalna Wymiana &amp; Barter</h1>
            <p className="app-subtitle">
              Ogłoszenia posortowane według Twojego dopasowania z uwzględnieniem wbudowanych
              umiejętności.
            </p>
          </div>
        </header>

        <TopNav
          activeTab={activeTab}
          onSelectTab={(tabId) => {
            setShowOnboarding(false);
            setActiveTab(tabId);
          }}
          user={user}
          matchesCount={matches.length}
          acceptedSentCount={acceptedSentCount}
          myListingsCount={myListings.length}
          incomingPendingCount={incomingPendingCount}
          onLogout={handleLogout}
        />

        {showOnboarding && user ? (
          <OnboardingWizard
            user={user}
            onSkip={() => {
              setShowOnboarding(false);
              setActiveTab("feed");
            }}
            onComplete={async (updatedUser) => {
              setUser(updatedUser);
              setShowOnboarding(false);
              setFeedNotice(
                "Profil i umiejętności zapisane! Dopasowania ogłoszeń zostały przeliczone.",
              );
              await refreshWorkspace();
              setActiveTab("feed");
            }}
          />
        ) : (
          <div key={activeTab} className="view-transition">
            {activeTab === "feed" && (
              <FeedView
                feedNotice={feedNotice}
                onClearNotice={() => setFeedNotice("")}
                onNavigateTab={setActiveTab}
                onOpenProposalModal={setProposalTarget}
              />
            )}

            {activeTab === "profile" && (
              <ProfileView
                key={user?.id || "guest"}
                user={user}
                onAuthSuccess={handleAuthSuccess}
                onLogout={handleLogout}
                onSkillsSaved={refreshWorkspace}
                onProfileUpdated={setUser}
                onStartTutorial={() => setShowOnboarding(true)}
              />
            )}

            {activeTab === "my-listings" && (
              <MyListingsView
                user={user}
                myListings={myListings}
                incomingMatches={incomingMatches}
                onRequireAuth={() => setActiveTab("profile")}
                onGoToCreate={() => setActiveTab("create")}
                onDataChanged={refreshWorkspace}
              />
            )}

            {activeTab === "create" && (
              <CreateListingForm
                user={user}
                onRequireAuth={() => setActiveTab("profile")}
                onListingCreated={async () => {
                  await refreshWorkspace();
                  setActiveTab("my-listings");
                }}
              />
            )}

            {activeTab === "matches" && (
              <MatchesList
                user={user}
                matches={matches}
                listings={listings}
                onGoToFeed={() => setActiveTab("feed")}
                onRequireAuth={() => setActiveTab("profile")}
                onDataChanged={refreshWorkspace}
                onReproposeListing={(targetListing) => setProposalTarget(targetListing)}
              />
            )}
          </div>
        )}

        {proposalTarget && (
          <ProposeExchangeModal
            listing={proposalTarget}
            user={user}
            onClose={() => setProposalTarget(null)}
            onRequireAuth={() => {
              setProposalTarget(null);
              setActiveTab("profile");
            }}
            onGoToSkills={() => {
              setProposalTarget(null);
              setActiveTab("profile");
            }}
            onProposalSent={async (created) => {
              setProposalTarget(null);
              setFeedNotice(
                `Wysłano propozycję wymiany dla „${created.listing_title}” (wynik: ${created.match_score} pkt). Możesz nią zarządzać w zakładce „Wysłane propozycje”.`,
              );
              await refreshWorkspace();
            }}
          />
        )}
      </div>
    </div>
  );
}
