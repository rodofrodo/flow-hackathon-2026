export default function FeedSearchBar({ searchInput, onSearchInputChange, onSearchSubmit }) {
  return (
    <section className="feed-search-bar" aria-label="Wyszukiwarka ogłoszeń">
      <form
        className="feed-search-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit();
        }}
      >
        <div className="feed-search-wrap">
          <input
            type="text"
            className="auth-input"
            aria-label="Szukaj po numerze OEM, zamienniku, tytule lub modelu"
            placeholder="Szukaj OEM (np. 03L253010G), części, modelu..."
            maxLength={120}
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
          />
          {searchInput && (
            <button
              type="button"
              className="feed-search-clear"
              aria-label="Wyczyść frazę wyszukiwania"
              onClick={() => onSearchInputChange("")}
            >
              ×
            </button>
          )}
        </div>
        <button type="submit" className="btn btn-primary">
          Szukaj
        </button>
      </form>
    </section>
  );
}
