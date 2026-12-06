import { AUTH_QUICK_CITIES } from "../../../config/constants.js";
import { CityAutocompleteInput } from "../../../shared/ui/index.js";

export default function LocationCityField({ city, onCityChange, geo }) {
  return (
    <div className="field-group">
      <label className="field-label" htmlFor="auth-city">
        Miejscowość (Polska)
      </label>
      <div className="auth-location-row">
        <CityAutocompleteInput
          id="auth-city"
          placeholder="Wpisz polskie miasto lub użyj GPS"
          value={city}
          onChange={(nextVal) => {
            onCityChange(nextVal);
            geo.resetGps();
          }}
          required
        />
        <button
          type="button"
          className={`auth-location-btn ${geo.usingGps ? "active" : ""}`}
          disabled={geo.geoLoading}
          onClick={geo.detectLocation}
        >
          {geo.geoLoading
            ? "Pobieranie..."
            : geo.usingGps
              ? "✓ Moja lokalizacja"
              : "📍 Moja lokalizacja"}
        </button>
      </div>

      {geo.geoHint.text ? (
        <div className="field-hint-row mt-xs">
          <span className={`hint-pill hint-${geo.geoHint.type || "neutral"}`}>
            {geo.geoHint.text}
          </span>
        </div>
      ) : !city.trim() ? (
        <div className="quick-city-row">
          <span className="text-2xs text-subtle">Szybki wybór:</span>
          {AUTH_QUICK_CITIES.map((quickCity) => (
            <button
              key={quickCity}
              type="button"
              className="quick-city-btn"
              onClick={() => geo.selectQuickCity(quickCity)}
            >
              {quickCity}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
