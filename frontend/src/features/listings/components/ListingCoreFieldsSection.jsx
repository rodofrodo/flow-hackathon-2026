import {
  ALLOWED_CONDITIONS_BY_TYPE,
  LISTING_TYPE_LABELS,
  MAX_DESCRIPTION_LENGTH,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  SETTLEMENT_MODE_LABELS,
} from "../../../config/constants.js";

export default function ListingCoreFieldsSection({
  form,
  isEdit,
  idPrefix,
  onFieldChange,
  onListingTypeChange,
}) {
  const allowedConditions = ALLOWED_CONDITIONS_BY_TYPE[form.listingType] || [];

  return (
    <>
      <div className="form-section-box">
        <div className="field-label mb-xs">Typ ogłoszenia</div>
        <div className="flex-row">
          {Object.entries(LISTING_TYPE_LABELS).map(([typeKey, label]) => (
            <button
              key={typeKey}
              type="button"
              disabled={isEdit}
              className={`btn btn-sm ${form.listingType === typeKey ? "btn-primary" : ""}`}
              onClick={() => onListingTypeChange(typeKey)}
            >
              {label}
            </button>
          ))}
        </div>
        {isEdit && (
          <div className="text-xs text-muted mt-xs">
            Typ ogłoszenia jest zablokowany po utworzeniu.
          </div>
        )}
      </div>

      <div className="auth-grid-2">
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-category`}>
            Kategoria podzespołu / usługi
          </label>
          <select
            id={`${idPrefix}-category`}
            className="auth-input"
            value={form.partCategory}
            onChange={(e) => onFieldChange("partCategory", e.target.value)}
          >
            {Object.entries(PART_CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-condition`}>
            Stan części / typ realizacji
          </label>
          <select
            id={`${idPrefix}-condition`}
            className="auth-input"
            value={form.condition}
            onChange={(e) => onFieldChange("condition", e.target.value)}
          >
            {allowedConditions.map((condKey) => (
              <option key={condKey} value={condKey}>
                {PART_CONDITION_LABELS[condKey] || condKey}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor={`${idPrefix}-title`}>
          Tytuł ogłoszenia (min. 4 znaki)
        </label>
        <input
          id={`${idPrefix}-title`}
          type="text"
          className="auth-input"
          maxLength={160}
          placeholder="np. Rdzeń turbosprężarki 2.0 TDI CFFB (Garrett / 03L253016T)"
          value={form.title}
          onChange={(e) => onFieldChange("title", e.target.value)}
          required
        />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor={`${idPrefix}-description`}>
          Opis szczegółowy
        </label>
        <textarea
          id={`${idPrefix}-description`}
          className="field-textarea"
          maxLength={MAX_DESCRIPTION_LENGTH}
          placeholder="Opisz stan części, przebieg, powód demontażu lub zakres usługi warsztatowej..."
          value={form.description}
          onChange={(e) => onFieldChange("description", e.target.value)}
        />
      </div>

      <div className="auth-grid-3">
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-settlement`}>
            Tryb rozliczenia
          </label>
          <select
            id={`${idPrefix}-settlement`}
            className="auth-input"
            value={form.settlementMode}
            onChange={(e) => onFieldChange("settlementMode", e.target.value)}
          >
            {Object.entries(SETTLEMENT_MODE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-value-pln`}>
            Szacowana wartość (PLN)
          </label>
          <input
            id={`${idPrefix}-value-pln`}
            type="text"
            className="auth-input"
            placeholder="np. 450"
            value={form.estimatedValuePln}
            onChange={(e) => onFieldChange("estimatedValuePln", e.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-max-cash`}>
            Maks. dopłata PLN (opcjonalnie)
          </label>
          <input
            id={`${idPrefix}-max-cash`}
            type="text"
            className="auth-input"
            disabled={form.settlementMode === "BARTER_ONLY"}
            placeholder={
              form.settlementMode === "BARTER_ONLY" ? "Brak przy czystym barterze" : "np. 600"
            }
            value={form.settlementMode === "BARTER_ONLY" ? "" : form.maxCashPln}
            onChange={(e) => onFieldChange("maxCashPln", e.target.value)}
          />
        </div>
      </div>
    </>
  );
}
