import { useCallback, useEffect, useState } from "react";
import { LISTING_TYPE_LABELS } from "../../config/constants.js";
import { listingsApi } from "../../services/api/index.js";
import { EmptyStateCard } from "../../shared/ui/index.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import ListingCard from "./components/ListingCard.jsx";

const PAGE_SIZE = 10;

export default function ListingsFeedView({
  onOpenDetail,
  onOpenAuthor,
  onManageListings,
  onGoToCreate,
}) {
  const { user } = useWorkspace();

  const [b2bOnly, setB2bOnly] = useState(false);
  const [listingType, setListingType] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadListings = useCallback(async (params) => {
    setLoading(true);
    setError("");
    try {
      const res = await listingsApi.listListings(params);
      setItems(Array.isArray(res?.items) ? res.items : []);
      setTotal(Number(res?.total) || 0);
    } catch (err) {
      setError(err.message || "Nie udało się pobrać listy ogłoszeń.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    listingsApi
      .listListings({
        account_type: b2bOnly ? "BUSINESS" : null,
        listing_type: listingType || null,
        sort: "NEWEST",
        page,
        page_size: PAGE_SIZE,
      })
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
  }, [b2bOnly, listingType, page]);

  function applyFilterChange({ nextB2b = b2bOnly, nextType = listingType, nextPage = 1 }) {
    setLoading(true);
    setB2bOnly(nextB2b);
    setListingType(nextType);
    setPage(nextPage);
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <section className="feed-toolbar">
        <div className="feed-toolbar-row">
          <div className="flex-row" role="group" aria-label="Filtr kont">
            <button
              type="button"
              className={`btn btn-sm ${!b2bOnly ? "btn-primary" : ""}`}
              onClick={() => applyFilterChange({ nextB2b: false, nextPage: 1 })}
            >
              Wszystkie konta
            </button>
            <button
              type="button"
              className={`btn btn-sm ${b2bOnly ? "btn-primary" : ""}`}
              onClick={() => applyFilterChange({ nextB2b: true, nextPage: 1 })}
            >
              Tylko firmy B2B
            </button>
          </div>

          <div className="flex-row-sm">
            <button
              type="button"
              className={`nav-tab ${listingType === "" ? "active" : ""}`}
              onClick={() => applyFilterChange({ nextType: "", nextPage: 1 })}
            >
              Wszystkie typy
            </button>
            {Object.entries(LISTING_TYPE_LABELS).map(([typeKey, label]) => (
              <button
                key={typeKey}
                type="button"
                className={`nav-tab ${listingType === typeKey ? "active" : ""}`}
                onClick={() => applyFilterChange({ nextType: typeKey, nextPage: 1 })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="feed-toolbar-row">
          <span className="pill-badge pill-gray">
            Znaleziono ogłoszeń: {total} • Strona {page} z {totalPages}
          </span>

          <div className="flex-row-sm">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                loadListings({
                  account_type: b2bOnly ? "BUSINESS" : null,
                  listing_type: listingType || null,
                  sort: "NEWEST",
                  page,
                  page_size: PAGE_SIZE,
                })
              }
              disabled={loading}
            >
              ↻ Odśwież
            </button>
            {user && (
              <button type="button" className="btn btn-primary btn-sm" onClick={onGoToCreate}>
                + Dodaj ogłoszenie
              </button>
            )}
          </div>
        </div>
      </section>

      {error && <div className="alert-box alert-error">{error}</div>}

      <main className="stack-lg">
        {loading ? (
          <div className="profile-card">Ładowanie ogłoszeń motoryzacyjnych...</div>
        ) : items.length === 0 ? (
          <EmptyStateCard
            compact
            title="Brak ogłoszeń dla wybranych filtrów"
            description="Spróbuj przełączyć filtr kont lub dodaj pierwsze ogłoszenie rdzenia, części albo usługi."
            actionLabel={b2bOnly || listingType ? "Wyczyść filtry" : "+ Dodaj ogłoszenie"}
            onAction={() => {
              if (b2bOnly || listingType) {
                applyFilterChange({ nextB2b: false, nextType: "", nextPage: 1 });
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
              isOwnListing={Boolean(user && listing.author_id === user.id)}
              onOpenDetail={onOpenDetail}
              onOpenAuthor={onOpenAuthor}
              onManageListing={onManageListings}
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
            onClick={() => applyFilterChange({ nextPage: Math.max(1, page - 1) })}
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
            onClick={() => applyFilterChange({ nextPage: Math.min(totalPages, page + 1) })}
          >
            Następna →
          </button>
        </div>
      )}
    </>
  );
}
