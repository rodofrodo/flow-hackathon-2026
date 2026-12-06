import { useId } from "react";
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
import { hasAnyActiveFilter } from "../listingHelpers.js";

export default function FeedFiltersSidebar({
  filters,
  onFilterChange,
  onResetFilters,
  vehicleMakes,
  user,
  total,
  page,
  totalPages,
  loading,
  onRefresh,
}) {
  const baseId = useId();
  const effectiveSort = filters.sort || (user ? "MATCH" : "NEWEST");
  const anyActive = hasAnyActiveFilter(filters);

  return (
    <aside className="feed-sidebar" aria-label="Filtry ogłoszeń">
      <div className="feed-sidebar-header">
        <div>
          <h2 className="feed-sidebar-title">Filtry</h2>
          <div className="text-xs text-muted">
            Znaleziono: <strong>{total}</strong> • Str. {page}/{totalPages}
          </div>
        </div>
        {anyActive && (
          <button type="button" className="btn btn-sm" onClick={onResetFilters}>
            Wyczyść
          </button>
        )}
      </div>

      <div className="feed-sidebar-group">
        <div className="field-label">Typ konta</div>
        <div className="sidebar-pill-group" role="group" aria-label="Filtr typu konta">
          <button
            type="button"
            className={`chip-toggle-btn ${!filters.b2bOnly ? "active" : ""}`}
            aria-pressed={!filters.b2bOnly}
            onClick={() => onFilterChange({ b2bOnly: false })}
          >
            Wszystkie konta
          </button>
          <button
            type="button"
            className={`chip-toggle-btn ${filters.b2bOnly ? "active" : ""}`}
            aria-pressed={filters.b2bOnly}
            onClick={() => onFilterChange({ b2bOnly: true })}
          >
            Tylko firmy B2B
          </button>
        </div>
      </div>

      <div className="feed-sidebar-group">
        <label className="field-label" htmlFor={`${baseId}-sort`}>
          Sortowanie
        </label>
        <select
          id={`${baseId}-sort`}
          className="auth-input auth-input-compact"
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

      <div className="feed-sidebar-group">
        <div className="field-label">Typ ogłoszenia</div>
        <div className="sidebar-type-list" role="group" aria-label="Typ ogłoszenia">
          <button
            type="button"
            className={`sidebar-type-btn ${filters.listingType === "" ? "active" : ""}`}
            aria-pressed={filters.listingType === ""}
            onClick={() => onFilterChange({ listingType: "" })}
          >
            Wszystkie typy
          </button>
          {Object.entries(LISTING_TYPE_LABELS).map(([typeKey, label]) => (
            <button
              key={typeKey}
              type="button"
              className={`sidebar-type-btn ${filters.listingType === typeKey ? "active" : ""}`}
              aria-pressed={filters.listingType === typeKey}
              onClick={() => onFilterChange({ listingType: typeKey })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {user && (
        <div className="feed-sidebar-group">
          <label className="inline-checkbox">
            <input
              type="checkbox"
              checked={filters.excludeMine}
              onChange={(e) => onFilterChange({ excludeMine: e.target.checked })}
            />
            <span>Ukryj moje ogłoszenia</span>
          </label>
        </div>
      )}

      <div className="feed-sidebar-fields">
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
          {filters.maxDistanceKm && (
            <div className="text-2xs text-muted mt-xs">
              Dystans od lokalizacji konta ({user?.city || "Gliwice"}) + oferty wysyłkowe.
            </div>
          )}
        </div>
      </div>

      <button type="button" className="btn btn-sm feed-sidebar-refresh" onClick={onRefresh} disabled={loading}>
        ↻ Odśwież listę
      </button>
    </aside>
  );
}
