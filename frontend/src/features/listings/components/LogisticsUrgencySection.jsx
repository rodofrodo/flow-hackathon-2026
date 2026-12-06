import {
  FULFILLMENT_MODE_LABELS,
  LISTING_STATUS_META,
  URGENCY_MODE_LABELS,
} from "../../../config/constants.js";

export default function LogisticsUrgencySection({ form, isEdit, idPrefix, onFieldChange }) {
  const statusOptions = isEdit ? ["ACTIVE", "DRAFT", "PAUSED", "ARCHIVED"] : ["ACTIVE", "DRAFT"];

  return (
    <div className="form-section-box stack-md">
      <div className="auth-grid-3">
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-fulfillment`}>
            Sposób realizacji
          </label>
          <select
            id={`${idPrefix}-fulfillment`}
            className="auth-input"
            value={form.fulfillmentMode}
            onChange={(e) => onFieldChange("fulfillmentMode", e.target.value)}
          >
            {Object.entries(FULFILLMENT_MODE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-city`}>
            Miejscowość
          </label>
          <input
            id={`${idPrefix}-city`}
            type="text"
            className="auth-input"
            maxLength={100}
            value={form.city}
            onChange={(e) => onFieldChange("city", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-status`}>
            Status publikacji
          </label>
          <select
            id={`${idPrefix}-status`}
            className="auth-input"
            value={form.status}
            onChange={(e) => onFieldChange("status", e.target.value)}
          >
            {statusOptions.map((st) => (
              <option key={st} value={st}>
                {LISTING_STATUS_META[st]?.label || st}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="auth-grid-3">
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-urgency`}>
            Pilność terminu
          </label>
          <select
            id={`${idPrefix}-urgency`}
            className="auth-input"
            value={form.urgencyMode}
            onChange={(e) => onFieldChange("urgencyMode", e.target.value)}
          >
            {Object.entries(URGENCY_MODE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {form.urgencyMode === "URGENT" && (
          <>
            <div className="field-group">
              <label className="field-label" htmlFor={`${idPrefix}-from`}>
                Okno od (opcjonalnie)
              </label>
              <input
                id={`${idPrefix}-from`}
                type="datetime-local"
                className="auth-input"
                value={form.availableFrom}
                onChange={(e) => onFieldChange("availableFrom", e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${idPrefix}-until`}>
                Ważne do (wymagane)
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
          </>
        )}
      </div>
    </div>
  );
}
