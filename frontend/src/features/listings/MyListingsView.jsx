import { useMemo, useState } from "react";
import { listingsApi } from "../../services/api/index.js";
import { useAsyncAction } from "../../shared/hooks/index.js";
import {
  AuthRequiredCard,
  EmptyStateCard,
  FilterToolbar,
  StatsGrid,
} from "../../shared/ui/index.js";
import EditListingModal from "./EditListingModal.jsx";
import MyListingItemCard from "./components/MyListingItemCard.jsx";

const FILTER_TABS = [
  { id: "ALL", label: "Wszystkie" },
  { id: "ACTIVE", label: "Aktywne" },
  { id: "DRAFT", label: "Szkice" },
  { id: "INACTIVE", label: "Wstrzymane / wygasłe / archiwum" },
];

export default function MyListingsView({
  user,
  myListings,
  onRequireAuth,
  onGoToCreate,
  onDataChanged,
  onOpenDetail,
}) {
  const [filterTab, setFilterTab] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingListing, setEditingListing] = useState(null);

  const action = useAsyncAction(onDataChanged);

  const counts = useMemo(() => {
    let active = 0;
    let draft = 0;
    let inactive = 0;
    for (const l of myListings) {
      if (l.status === "ACTIVE") active += 1;
      else if (l.status === "DRAFT") draft += 1;
      else inactive += 1;
    }
    return { ALL: myListings.length, ACTIVE: active, DRAFT: draft, INACTIVE: inactive };
  }, [myListings]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myListings.filter((l) => {
      if (filterTab === "ACTIVE" && l.status !== "ACTIVE") return false;
      if (filterTab === "DRAFT" && l.status !== "DRAFT") return false;
      if (filterTab === "INACTIVE" && (l.status === "ACTIVE" || l.status === "DRAFT")) {
        return false;
      }
      if (!q) return true;
      return (
        l.title?.toLowerCase().includes(q) ||
        l.oem_number?.toLowerCase().includes(q) ||
        l.oem_normalized?.toLowerCase().includes(q) ||
        l.model_name?.toLowerCase().includes(q)
      );
    });
  }, [myListings, filterTab, searchQuery]);

  if (!user) {
    return (
      <AuthRequiredCard
        title="Moje ogłoszenia"
        message="Zaloguj się, aby zarządzać swoimi ogłoszeniami rdzeni, części i usług."
        onRequireAuth={onRequireAuth}
      />
    );
  }

  function handleStatusChange(listing, nextStatus) {
    return action.runAction(
      listing.id,
      () => listingsApi.updateListing(listing.id, { status: nextStatus }),
      {
        successMessage: `Zmieniono status ogłoszenia „${listing.title}”.`,
        fallbackError: "Nie udało się zmienić statusu ogłoszenia.",
      },
    );
  }

  function handleDelete(listing) {
    return action.runAction(listing.id, () => listingsApi.deleteListing(listing.id), {
      successMessage: (result) =>
        result?.status === "archived"
          ? `Zarchiwizowano ogłoszenie „${listing.title}”.`
          : `Usunięto ogłoszenie „${listing.title}”.`,
      fallbackError: "Nie udało się usunąć ogłoszenia.",
    });
  }

  return (
    <div>
      <section className="profile-card">
        <div className="panel-card-header">
          <div>
            <h2>Moje ogłoszenia</h2>
            <p className="app-subtitle">
              Zarządzaj swoimi ofertami części, rdzeni i usług warsztatowych.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoToCreate}>
            + Dodaj ogłoszenie
          </button>
        </div>

        <StatsGrid
          items={[
            { label: "Wszystkie", value: counts.ALL },
            { label: "Aktywne", value: counts.ACTIVE, accent: "green" },
            { label: "Szkice", value: counts.DRAFT, accent: "amber" },
            { label: "Nieaktywne / archiwum", value: counts.INACTIVE },
          ]}
        />

        {myListings.length > 0 && (
          <FilterToolbar
            tabs={FILTER_TABS}
            activeTab={filterTab}
            onTabChange={setFilterTab}
            counts={counts}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Szukaj po tytule, OEM lub modelu..."
          />
        )}
      </section>

      {action.notice && (
        <div className="alert-box alert-success" role="status">
          {action.notice}
        </div>
      )}
      {action.error && (
        <div className="alert-box alert-error" role="alert">
          {action.error}
        </div>
      )}

      {myListings.length === 0 ? (
        <EmptyStateCard
          title="Nie masz jeszcze żadnych ogłoszeń"
          description="Dodaj pierwsze ogłoszenie rdzenia, sprawnej części lub usługi warsztatowej."
          actionLabel="+ Dodaj ogłoszenie"
          onAction={onGoToCreate}
        />
      ) : filtered.length === 0 ? (
        <EmptyStateCard
          compact
          description="Brak ogłoszeń pasujących do wybranych filtrów."
          actionLabel="Pokaż wszystkie"
          variant="secondary"
          onAction={() => {
            setFilterTab("ALL");
            setSearchQuery("");
          }}
        />
      ) : (
        <div className="stack-lg">
          {filtered.map((listing) => (
            <MyListingItemCard
              key={listing.id}
              listing={listing}
              isBusy={action.busyId === listing.id}
              onOpenDetail={onOpenDetail}
              onEdit={setEditingListing}
              onStatusChange={handleStatusChange}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {editingListing && (
        <EditListingModal
          key={editingListing.id}
          listing={editingListing}
          user={user}
          onClose={() => setEditingListing(null)}
          onSaved={async (updated) => {
            setEditingListing(null);
            action.setNotice(`Zapisano zmiany w ogłoszeniu „${updated.title}”.`);
            if (onDataChanged) await onDataChanged();
          }}
        />
      )}
    </div>
  );
}
