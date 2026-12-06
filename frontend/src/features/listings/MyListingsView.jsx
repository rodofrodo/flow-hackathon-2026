import { useMemo, useState } from "react";
import {
  LISTING_STATUS_META,
  LISTING_TYPE_LABELS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
} from "../../config/constants.js";
import { getMediaUrl, listingsApi } from "../../services/api/index.js";
import { useAsyncAction } from "../../shared/hooks/index.js";
import {
  AuthRequiredCard,
  ConfirmActionButton,
  EmptyStateCard,
  FilterToolbar,
  StatsGrid,
} from "../../shared/ui/index.js";
import { formatDateTime, formatGroszeToPln } from "../../shared/utils/index.js";
import EditListingModal from "./EditListingModal.jsx";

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
      if (filterTab === "INACTIVE" && (l.status === "ACTIVE" || l.status === "DRAFT")) return false;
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
      successMessage: `Usunięto ogłoszenie „${listing.title}”.`,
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
            searchPlaceholder="Szukaj po tytule, numerze OEM lub modelu..."
          />
        )}
      </section>

      {action.notice && <div className="alert-box alert-success">{action.notice}</div>}
      {action.error && <div className="alert-box alert-error">{action.error}</div>}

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
          {filtered.map((listing) => {
            const stMeta = LISTING_STATUS_META[listing.status] || {
              label: listing.status,
              className: "pill-gray",
            };
            const isBusy = action.busyId === listing.id;
            const cover = listing.media?.[0];
            const canEdit = listing.status !== "COMPLETED";

            return (
              <article key={listing.id} className="my-listing-card">
                <div className="listing-card-body-row">
                  {cover && (
                    <div className="listing-cover-box" onClick={() => onOpenDetail?.(listing)}>
                      <img
                        src={cover.url || getMediaUrl(cover.id)}
                        alt={listing.title}
                        className="listing-cover-img"
                      />
                    </div>
                  )}

                  <div className="listing-main-col">
                    <div className="listing-card-top">
                      <div className="flex-row">
                        <span className={`pill-badge ${stMeta.className}`}>{stMeta.label}</span>
                        <span className="pill-badge pill-gray">
                          {LISTING_TYPE_LABELS[listing.listing_type] || listing.listing_type}
                        </span>
                        <span className="pill-badge pill-gray">
                          {PART_CATEGORY_LABELS[listing.part_category] || listing.part_category}
                        </span>
                        {listing.urgency_mode === "URGENT" && (
                          <span className="pill-badge pill-red">
                            ⏰ Do {formatDateTime(listing.available_until)}
                          </span>
                        )}
                      </div>

                      <strong className="text-sm">
                        {formatGroszeToPln(listing.estimated_value_grosze)}
                      </strong>
                    </div>

                    <div>
                      <h3 className="card-title-md">{listing.title}</h3>
                      <div className="flex-row text-xs text-muted mt-xs">
                        <span>{PART_CONDITION_LABELS[listing.condition] || listing.condition}</span>
                        {listing.oem_number && <span>• OEM: {listing.oem_number}</span>}
                        <span>• Zdjęcia: {listing.media?.length || 0}/5</span>
                        <span>• 📍 {listing.city}</span>
                      </div>
                    </div>

                    <div className="my-listing-actions">
                      <div className="flex-row">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onOpenDetail?.(listing)}
                        >
                          Podgląd
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={isBusy}
                            onClick={() => setEditingListing(listing)}
                          >
                            ✏️ Edytuj
                          </button>
                        )}
                        {listing.status === "ACTIVE" ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(listing, "PAUSED")}
                          >
                            ⏸ Wstrzymaj
                          </button>
                        ) : canEdit && listing.status !== "EXPIRED" ? (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(listing, "ACTIVE")}
                          >
                            ▶ Aktywuj
                          </button>
                        ) : null}
                        {listing.status !== "ARCHIVED" && canEdit && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(listing, "ARCHIVED")}
                          >
                            Archiwizuj
                          </button>
                        )}
                        <ConfirmActionButton
                          label="🗑 Usuń"
                          confirmLabel="Potwierdź usunięcie"
                          busyLabel="Usuwanie..."
                          busy={isBusy}
                          onConfirm={() => handleDelete(listing)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editingListing && (
        <EditListingModal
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
