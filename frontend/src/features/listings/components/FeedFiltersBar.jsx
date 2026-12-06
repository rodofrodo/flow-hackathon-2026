import { useId, useState } from "react";
import {
  DISTANCE_RADIUS_OPTIONS,
  FULFILLMENT_MODE_LABELS,
  LISTING_SORT_LABELS,
  LISTING_TYPE_LABELS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  SETTLEMENT_MODE_LABELS,
  URGENCY_MODE_LABELS,
} from "../../../config/constants.js";
import { CollapseReveal } from "../../../shared/ui/index.js";
import { countAdvancedFilters, hasAnyActiveFilter } from "../listingHelpers.js";

export default function FeedFiltersBar({
  filters,
  searchInput,
  onSearchInputChange,
  onSearchSubmit,
  onFilterChange,
  onResetFilters,
  vehicleMakes,
  user,
  total,
  page,
  totalPages,
  loading,
  onRefresh,
  onGoToCreate,
}) {
  const baseId = useId();
  const [showAdvanced, setShowAdvanced] = useState(false);

  const effectiveSort = filters.sort || (user ? "MATCH" : "NEWEST");
  const advancedCount = countAdvancedFilters(filters);
  const anyActive = hasAnyActiveFilter(filters);

  return (
    <section className="feed-toolbar" aria-label="Wyszukiwarka i filtry ogłoszeń">
      <div className="feed-toolbar-row">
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

        <div className="flex-row flex-center">
          <div className="flex-row-sm" role="group" aria-label="Filtr typu konta">
            <button
              type="button"
              className={`btn btn-sm ${!filters.b2bOnly ? "btn-primary" : ""}`}
              aria-pressed={!filters.b2bOnly}
              onClick={() => onFilterChange({ b2bOnly: false })}
            >
              Wszystkie konta
            </button>
            <button
              type="button"
              className={`btn btn-sm ${filters.b2bOnly ? "btn-primary" : ""}`}
              aria-pressed={filters.b2bOnly}
              onClick={() => onFilterChange({ b2bOnly: true })}
            >
              Tylko firmy B2B
            </button>
          </div>

          <select
            className="auth-input feed-sort-select"
            aria-label="Sortowanie ogłoszeń"
            value={effectiveSort}
            onChange={(e) => onFilterChange({ sort: e.target.value })}
          >
            {Object.entries(LISTING_SORT_LABELS).map(([sortKey, label]) => {
              const disabled = sortKey === "MATCH" && !user;
              return (
                <option key={sortKey} value={sortKey} disabled={disabled}>
                  {disabled ? `${label} — po zalogowaniu` : label}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      <div className="feed-toolbar-row">
        <div className="flex-row-sm" role="group" aria-label="Typ ogłoszenia">
          <button
            type="button"
            className={`nav-tab ${filters.listingType === "" ? "active" : ""}`}
            aria-pressed={filters.listingType === ""}
            onClick={() => onFilterChange({ listingType: "" })}
          >
            Wszystkie typy
          </button>
          {Object.entries(LISTING_TYPE_LABELS).map(([typeKey, label]) => (
            <button
              key={typeKey}
              type="button"
              className={`nav-tab ${filters.listingType === typeKey ? "active" : ""}`}
              aria-pressed={filters.listingType === typeKey}
              onClick={() => onFilterChange({ listingType: typeKey })}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-row flex-center">
          {user && (
            <label className="inline-checkbox">
              <input
                type="checkbox"
                checked={filters.excludeMine}
                onChange={(e) => onFilterChange({ excludeMine: e.target.checked })}
              />
              <span>Ukryj moje</span>
            </label>
          )}
          <button
            type="button"
            className={`btn btn-sm ${showAdvanced || advancedCount > 0 ? "btn-primary" : ""}`}
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((prev) => !prev)}
          >
            {advancedCount > 0
              ? `Filtry zaawansowane (${advancedCount})`
              : "Filtry zaawansowane"}{" "}
            {showAdvanced ? "▴" : "▾"}
          </button>
        </div>
      </div>

      <CollapseReveal open={showAdvanced}>
        <div className="feed-advanced-panel">
          <div className="feed-advanced-grid">
            <div className="field-group">
              <label className="field-label" htmlFor={`${baseId}-cat`}>
                Kategoria
              </label>
              <select
                id={`${baseId}-cat`}
                className="auth-input auth-input-compact"
                value={filters.partCategory}
                onChange={(e) => onFilterChange({ partCategory: e.target.value })}
              >
                <option value="">Wszystkie kategorie</option>
                {Object.entries(PART_CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${baseId}-cond`}>
                Stan części
              </label>
              <select
                id={`${baseId}-cond`}
                className="auth-input auth-input-compact"
                value={filters.condition}
                onChange={(e) => onFilterChange({ condition: e.target.value })}
              >
                <option value="">Dowolny stan</option>
                {Object.entries(PART_CONDITION_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${baseId}-make`}>
                Marka pojazdu
              </label>
              <select
                id={`${baseId}-make`}
                className="auth-input auth-input-compact"
                value={filters.vehicleMakeId}
                onChange={(e) => onFilterChange({ vehicleMakeId: e.target.value })}
              >
                <option value="">Wszystkie marki</option>
                {vehicleMakes.map((make) => (
                  <option key={make.id} value={make.id}>
                    {make.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${baseId}-year`}>
                Rocznik pojazdu
              </label>
              <input
                id={`${baseId}-year`}
                type="number"
                min={1950}
                max={2100}
                className="auth-input auth-input-compact"
                placeholder="np. 2012"
                value={filters.year}
                onChange={(e) => onFilterChange({ year: e.target.value })}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${baseId}-settlement`}>
                Rozliczenie
              </label>
              <select
                id={`${baseId}-settlement`}
                className="auth-input auth-input-compact"
                value={filters.settlementMode}
                onChange={(e) => onFilterChange({ settlementMode: e.target.value })}
              >
                <option value="">Dowolne rozliczenie</option>
                {Object.entries(SETTLEMENT_MODE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${baseId}-urgency`}>
                Pilność terminu
              </label>
              <select
                id={`${baseId}-urgency`}
                className="auth-input auth-input-compact"
                value={filters.urgencyMode}
                onChange={(e) => onFilterChange({ urgencyMode: e.target.value })}
              >
                <option value="">Wszystkie terminy</option>
                {Object.entries(URGENCY_MODE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${baseId}-fulfill`}>
                Sposób realizacji
              </label>
              <select
                id={`${baseId}-fulfill`}
                className="auth-input auth-input-compact"
                value={filters.fulfillmentMode}
                onChange={(e) => onFilterChange({ fulfillmentMode: e.target.value })}
              >
                <option value="">Odbiór lub wysyłka</option>
                {Object.entries(FULFILLMENT_MODE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${baseId}-dist`}>
                Maks. odległość
              </label>
              <select
                id={`${baseId}-dist`}
                className="auth-input auth-input-compact"
                value={filters.maxDistanceKm}
                onChange={(e) => onFilterChange({ maxDistanceKm: e.target.value })}
              >
                <option value="">Cała Polska (bez limitu)</option>
                {DISTANCE_RADIUS_OPTIONS.map((km) => (
                  <option key={km} value={km}>
                    Do {km} km (+ oferty z wysyłką)
                  </option>
                ))}
              </select>
            </div>
          </div>
          {filters.maxDistanceKm && (
            <div className="text-xs text-muted mt-xs">
              Filtr odległości liczy dystans od lokalizacji Twojego konta ({user?.city || "Gliwice"}
              ) i zawsze uwzględnia ogłoszenia z wysyłką kurierską.
            </div>
          )}
        </div>
      </CollapseReveal>

      <div className="feed-toolbar-row">
        <span className="pill-badge pill-gray">
          Znaleziono: {total} • Strona {page} z {totalPages}
        </span>

        <div className="flex-row-sm">
          {anyActive && (
            <button type="button" className="btn btn-sm" onClick={onResetFilters}>
              ✕ Wyczyść filtry
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={onRefresh} disabled={loading}>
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
  );
}
