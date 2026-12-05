import {
  LISTING_STATUS_OPTIONS,
  MAX_DESCRIPTION_LENGTH,
  PILLAR_OPTIONS,
  QUICK_CITIES,
} from "../../../config/constants.js";
import { BioField, CollapseReveal } from "../../../shared/ui/index.js";
import CatalogItemSelector from "./CatalogItemSelector.jsx";

export default function ListingFormFields({
  idPrefix,
  form,
  catalogItems,
  showStatus = false,
  showSectionHeadings = false,
}) {
  const titleInputClass =
    form.cleanTitle.length === 0
      ? form.titleTouched
        ? "is-invalid"
        : ""
      : form.titleValid
        ? "is-valid"
        : "is-invalid";

  return (
    <>
      <div>
        {showSectionHeadings && (
          <h3 className="listing-section-title">1. Podstawowe informacje</h3>
        )}

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-title`}>
            Tytuł ogłoszenia *
          </label>
          <input
            id={`${idPrefix}-title`}
            type="text"
            className={`auth-input ${titleInputClass}`}
            placeholder="np. 10 kg świeżych malin prosto z pola"
            value={form.title}
            onBlur={() => form.setTitleTouched(true)}
            onChange={(e) => form.setTitle(e.target.value)}
            required
          />
          <CollapseReveal open={form.cleanTitle.length > 0 || form.titleTouched}>
            <div className="field-hint-row">
              {form.titleValid ? (
                <span className="hint-pill hint-ok">✓ Czytelny tytuł ogłoszenia</span>
              ) : (
                <span className="hint-pill hint-warn">
                  Wpisz krótki, konkretny tytuł (min. 4 znaki)
                </span>
              )}
            </div>
          </CollapseReveal>
        </div>

        {showStatus && (
          <div className="auth-grid-2">
            <div className="field-group">
              <span className="field-label">Status ogłoszenia</span>
              <div className="weight-pills" role="radiogroup" aria-label="Status ogłoszenia">
                {LISTING_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={form.status === opt.id}
                    className={`weight-pill ${form.status === opt.id ? "active" : ""}`}
                    onClick={() => form.setStatus(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <LocationField
              id={`${idPrefix}-location`}
              label="Lokalizacja"
              value={form.locationLabel}
              onChange={form.setLocationLabel}
            />
          </div>
        )}

        <div className="field-group">
          <span className="field-label">Kategoria ogłoszenia</span>
          <div className="pillar-radio-grid" role="radiogroup" aria-label="Kategoria ogłoszenia">
            {PILLAR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={form.pillar === opt.id}
                className={`pillar-radio-btn ${form.pillar === opt.id ? "active" : ""}`}
                onClick={() => form.setPillar(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <BioField
          id={`${idPrefix}-desc`}
          label="Opis szczegółowy"
          value={form.description}
          onChange={form.setDescription}
          maxLength={MAX_DESCRIPTION_LENGTH}
          meterTargetLen={160}
          placeholder="Opisz stan przedmiotu, miejsce odbioru lub szczegóły usługi..."
        />

        {!showStatus && (
          <LocationField
            id={`${idPrefix}-location`}
            label="Lokalizacja odbioru lub wykonania"
            value={form.locationLabel}
            onChange={form.setLocationLabel}
            showQuickLabel
          />
        )}
      </div>

      <div className={showSectionHeadings ? "listing-section" : ""}>
        {showSectionHeadings && <h3 className="listing-section-title">2. Zasoby wymiany</h3>}
        <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginBottom: "16px" }}>
          <CatalogItemSelector
            title="Co oferujesz *"
            variant="offering"
            catalogItems={catalogItems}
            selectedItems={form.offeringItems}
            onChange={form.setOfferingItems}
          />
          <CatalogItemSelector
            title="Czego oczekujesz w zamian *"
            variant="wanting"
            catalogItems={catalogItems}
            selectedItems={form.wantingItems}
            onChange={form.setWantingItems}
          />
        </div>
      </div>

      <div className={showSectionHeadings ? "listing-section" : ""}>
        {showSectionHeadings && (
          <h3 className="listing-section-title">3. Dostępność czasowa</h3>
        )}

        <div className="mode-toggle-grid">
          <button
            type="button"
            className={`listing-mode-card ${
              form.availabilityMode === "FLEXIBLE" ? "active-flexible" : ""
            }`}
            onClick={() => form.selectAvailabilityMode("FLEXIBLE")}
          >
            <div style={{ fontWeight: 700, marginBottom: "4px", color: "#0f172a" }}>
              🕒 Elastyczny termin
            </div>
            <div style={{ fontSize: "13px", color: "#475569", lineHeight: 1.45 }}>
              Wymiana bez presji godziny — dogadacie się w dogodnym czasie.
            </div>
          </button>

          <button
            type="button"
            className={`listing-mode-card ${
              form.availabilityMode === "STRICT" ? "active-strict" : ""
            }`}
            onClick={() => form.selectAvailabilityMode("STRICT")}
          >
            <div style={{ fontWeight: 700, marginBottom: "4px", color: "#0f172a" }}>
              ⏰ Konkretne okno czasowe
            </div>
            <div style={{ fontSize: "13px", color: "#475569", lineHeight: 1.45 }}>
              Dokładny dzień i godziny odbioru lub wykonania — idealne dla świeżych plonów i pilnych
              spraw.
            </div>
          </button>
        </div>

        <CollapseReveal open={form.availabilityMode === "STRICT"}>
          <div className="strict-window-box" style={{ marginBottom: "14px" }}>
            <div className="auth-grid-2">
              <div className="field-group" style={{ marginBottom: 0 }}>
                <label className="field-label" htmlFor={`${idPrefix}-strict-from`}>
                  Początek okna *
                </label>
                <input
                  id={`${idPrefix}-strict-from`}
                  type="datetime-local"
                  className={`auth-input ${form.strictValidation.valid ? "is-valid" : "is-invalid"}`}
                  value={form.availableFrom}
                  onChange={(e) => form.updateAvailableFrom(e.target.value)}
                  required={form.availabilityMode === "STRICT"}
                />
              </div>

              <div className="field-group" style={{ marginBottom: 0 }}>
                <label className="field-label" htmlFor={`${idPrefix}-strict-until`}>
                  Koniec okna *
                </label>
                <input
                  id={`${idPrefix}-strict-until`}
                  type="datetime-local"
                  className={`auth-input ${form.strictValidation.valid ? "is-valid" : "is-invalid"}`}
                  value={form.availableUntil}
                  onChange={(e) => form.updateAvailableUntil(e.target.value)}
                  required={form.availabilityMode === "STRICT"}
                />
              </div>
            </div>

            <div className="field-hint-row" style={{ marginTop: "8px" }}>
              <span className={`hint-pill hint-${form.strictValidation.message.type}`}>
                {form.strictValidation.message.text}
              </span>
            </div>
          </div>
        </CollapseReveal>
      </div>
    </>
  );
}

function LocationField({ id, label, value, onChange, showQuickLabel = false }) {
  return (
    <div className="field-group">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        className={`auth-input ${value.trim() ? "is-valid" : ""}`}
        placeholder="np. Gliwice"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="quick-city-row">
        {showQuickLabel && (
          <span style={{ fontSize: "11px", color: "#64748b" }}>Szybki wybór:</span>
        )}
        {QUICK_CITIES.map((city) => (
          <button
            key={city}
            type="button"
            className="quick-city-btn"
            onClick={() => onChange(city)}
          >
            {city}
          </button>
        ))}
      </div>
    </div>
  );
}
