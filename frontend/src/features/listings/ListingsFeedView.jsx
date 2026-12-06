import { useEffect, useRef, useState } from "react";
import { listingsApi } from "../../services/api/index.js";
import { EmptyStateCard } from "../../shared/ui/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import FeedFiltersSidebar from "./components/FeedFiltersSidebar.jsx";
import FeedSearchBar from "./components/FeedSearchBar.jsx";
import ListingCard from "./components/ListingCard.jsx";
import {
  buildListingsSearchParams,
  DEFAULT_FEED_FILTERS,
  hasAnyActiveFilter,
} from "./listingHelpers.js";

const PAGE_SIZE = 10;

export default function ListingsFeedView({
  onOpenDetail,
  onOpenAuthor,
  onGoToCreate,
  onRequireAuth,
}) {
  const { user } = useWorkspace();
  const { vehicleMakes } = useReferenceData();

  const [filters, setFilters] = useState(DEFAULT_FEED_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const searchDebounceRef = useRef(null);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const params = buildListingsSearchParams(filters, {
      user,
      page,
      pageSize: PAGE_SIZE,
    });

    listingsApi
      .listListings(params)
      .then((res) => {
        if (!active) return;
        setItems(Array.isArray(res?.items) ? res.items : []);
        setTotal(Number(res?.total) || 0);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się pobrać listy ogłoszeń.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, user, page, reloadTick]);

  function applyFilterPatch(patch, nextPage = 1) {
    setLoading(true);
    setError("");
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(nextPage);
  }

  function handleSearchInputChange(nextVal) {
    setSearchInput(nextVal);
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    if (nextVal === "") {
      applyFilterPatch({ q: "" }, 1);
      return;
    }
    searchDebounceRef.current = setTimeout(() => {
      applyFilterPatch({ q: nextVal }, 1);
    }, 300);
  }

  function handleSearchSubmit() {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    applyFilterPatch({ q: searchInput }, 1);
  }

  function handleResetFilters() {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    setSearchInput("");
    setLoading(true);
    setError("");
    setFilters(DEFAULT_FEED_FILTERS);
    setPage(1);
  }

  function handlePageChange(nextPage) {
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  function handleRefresh() {
    setLoading(true);
    setError("");
    setReloadTick((n) => n + 1);
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const anyFilter = hasAnyActiveFilter(filters);

  return (
    <div className="feed-layout">
      <FeedFiltersSidebar
        filters={filters}
        onFilterChange={(patch) => applyFilterPatch(patch, 1)}
        onResetFilters={handleResetFilters}
        vehicleMakes={vehicleMakes}
        user={user}
        total={total}
        page={page}
        totalPages={totalPages}
        loading={loading}
        onRefresh={handleRefresh}
      />

      <div className="feed-content-col stack-lg">
        <FeedSearchBar
          searchInput={searchInput}
          onSearchInputChange={handleSearchInputChange}
          onSearchSubmit={handleSearchSubmit}
        />

        {!user && (
          <div className="match-guest-banner">
            <div className="text-sm">
              <strong>Dopasowanie obustronne (%) i szacunek dopłaty PLN:</strong> Zaloguj się, aby
              zobaczyć trafność każdej oferty względem Twoich ogłoszeń i specjalizacji warsztatu.
            </div>
            {onRequireAuth && (
              <button type="button" className="btn btn-sm" onClick={onRequireAuth}>
                Zaloguj się
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="alert-box alert-error" role="alert">
            {error}
          </div>
        )}

        <main className="stack-lg">
          {loading ? (
            <div className="profile-card">Ładowanie ogłoszeń motoryzacyjnych...</div>
          ) : items.length === 0 ? (
            <EmptyStateCard
              compact
              title="Brak ogłoszeń dla wybranych filtrów"
              description="Spróbuj rozszerzyć wyszukiwanie OEM, zmienić limit kilometrów lub wyczyścić filtry."
              actionLabel={anyFilter ? "Wyczyść filtry" : "+ Dodaj ogłoszenie"}
              onAction={() => {
                if (anyFilter) {
                  handleResetFilters();
                } else {
                  onGoToCreate();
                }
              }}
            />
          ) : (
            items.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                onOpenDetail={onOpenDetail}
                onOpenAuthor={onOpenAuthor}
              />
            ))
          )}
        </main>

        {totalPages > 1 && (
          <div className="pagination-bar">
            <button
              type="button"
              className="btn btn-sm"
              disabled={page <= 1 || loading}
              onClick={() => handlePageChange(Math.max(1, page - 1))}
            >
              ← Poprzednia
            </button>
            <span className="text-sm text-muted">
              Strona {page} z {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={page >= totalPages || loading}
              onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
            >
              Następna →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
