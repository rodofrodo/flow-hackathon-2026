import { CityAutocompleteInput } from "../../../shared/ui/index.js";

function toLocalDatetimeValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const SETTLEMENT_OPTIONS = [
  { key: "BARTER_WITH_CASH", label: "Wymiana + dopłata" },
  { key: "BARTER_ONLY", label: "Tylko wymiana" },
  { key: "CASH_ONLY", label: "Gotówka" },
];

const PART_FULFILLMENT_OPTIONS = [
  { key: "BOTH", label: "Odbiór i wysyłka" },
  { key: "SHIPPING", label: "Wysyłka" },
  { key: "LOCAL_PICKUP", label: "Odbiór" },
];

const SERVICE_FULFILLMENT_OPTIONS = [
  { key: "ON_SITE_SERVICE", label: "W warsztacie" },
  { key: "BOTH", label: "Warsztat / wysyłka" },
  { key: "SHIPPING", label: "Wysyłkowo" },
];

export default function LogisticsUrgencySection({ form, idPrefix, onFieldChange }) {
  const isService = form.listingType === "SERVICE";
  const fulfillmentOptions = isService ? SERVICE_FULFILLMENT_OPTIONS : PART_FULFILLMENT_OPTIONS;
  const isUrgent = form.urgencyMode === "URGENT";

  function applyQuickDeadline(hours) {
    const dt = new Date(Date.now() + hours * 3600 * 1000);
    onFieldChange("availableUntil", toLocalDatetimeValue(dt));
  }

  function handleUrgentToggle() {
    const next = isUrgent ? "FLEXIBLE" : "URGENT";
    onFieldChange("urgencyMode", next);
    if (next === "URGENT" && !form.availableUntil) {
      applyQuickDeadline(72);
    }
  }

  return (
    <div className="stack-md">
      <div className="auth-grid-2">
        <div className="field-group">
          <span className="field-label">Rozliczenie</span>
          <div className="lf-segmented" role="group" aria-label="Tryb rozliczenia">
            {SETTLEMENT_OPTIONS.map((opt) => {
              const active = form.settlementMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  className={`lf-segmented-btn ${active ? "active" : ""}`}
                  onClick={() => onFieldChange("settlementMode", opt.key)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">Sposób realizacji</span>
          <div className="lf-segmented" role="group" aria-label="Sposób realizacji">
            {fulfillmentOptions.map((opt) => {
              const active = form.fulfillmentMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  className={`lf-segmented-btn ${active ? "active" : ""}`}
                  onClick={() => onFieldChange("fulfillmentMode", opt.key)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="auth-grid-2">
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-city`}>
            Miejscowość
          </label>
          <CityAutocompleteInput
            id={`${idPrefix}-city`}
            placeholder="np. Gliwice"
            value={form.city}
            onChange={(val) => onFieldChange("city", val)}
            required
          />
        </div>

        <div className="field-group">
          <span className="field-label">Priorytet</span>
          <button
            type="button"
            role="switch"
            aria-checked={isUrgent}
            className={`lf-switch-card ${isUrgent ? "active" : ""}`}
            onClick={handleUrgentToggle}
          >
            <span className="lf-switch-copy">
              <span className="lf-switch-title">Tryb pilny</span>
              <span className="lf-switch-sub">Auto na podnośniku</span>
            </span>
            <span className={`lf-switch-track ${isUrgent ? "active" : ""}`} aria-hidden="true">
              <span className="lf-switch-thumb" />
            </span>
          </button>
        </div>
      </div>

      {isUrgent && (
        <div className="lf-urgent-box">
          <div className="lf-urgent-grid">
            <div className="field-group">
              <label className="field-label" htmlFor={`${idPrefix}-until`}>
                Ważne do *
              </label>
              <input
                id={`${idPrefix}-until`}
                type="datetime-local"
                className="auth-input"
                value={form.availableUntil}
                onChange={(e) => onFieldChange("availableUntil", e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <span className="field-label">Szybki termin</span>
              <div className="lf-segmented lf-segmented-compact">
                <button
                  type="button"
                  className="lf-segmented-btn"
                  onClick={() => applyQuickDeadline(24)}
                >
                  +24h
                </button>
                <button
                  type="button"
                  className="lf-segmented-btn"
                  onClick={() => applyQuickDeadline(72)}
                >
                  +3 dni
                </button>
                <button
                  type="button"
                  className="lf-segmented-btn"
                  onClick={() => applyQuickDeadline(168)}
                >
                  +7 dni
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
