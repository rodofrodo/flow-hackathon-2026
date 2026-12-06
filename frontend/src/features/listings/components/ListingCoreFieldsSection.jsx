import {
  ALLOWED_CONDITIONS_BY_TYPE,
  LISTING_PART_CATEGORY_GROUPS,
  LISTING_TYPE_LABELS,
  MAX_DESCRIPTION_LENGTH,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
} from "../../../config/constants.js";

const TYPE_DESCRIPTIONS = {
  PART_WORKING: "Używana, po regeneracji lub nowa",
  PART_CORE: "Uszkodzona lub z demontażu",
  SERVICE: "Diagnostyka, regeneracja, naprawa",
};

const TITLE_PLACEHOLDERS = {
  PART_WORKING: "np. Turbosprężarka po regeneracji 2.0 TDI CFFB (03L253010G)",
  PART_CORE: "np. Turbosprężarka 2.0 TDI CFFB do regeneracji (03L253016T)",
  SERVICE: "np. Kodowanie sterowników ECU i adaptacje VAG (Gliwice / wysyłkowo)",
};

export default function ListingCoreFieldsSection({
  form,
  user,
  isEdit,
  idPrefix,
  onFieldChange,
  onListingTypeChange,
}) {
  const isBusiness = user?.account_type === "BUSINESS";
  const showServiceOption = isBusiness || form.listingType === "SERVICE";
  const visibleTypes = showServiceOption
    ? ["PART_WORKING", "PART_CORE", "SERVICE"]
    : ["PART_WORKING", "PART_CORE"];

  const allowedConditions = ALLOWED_CONDITIONS_BY_TYPE[form.listingType] || [];
  const isService = form.listingType === "SERVICE";

  return (
    <div className="stack-md">
      <div>
        <div className="field-label mb-xs">Co chcesz wystawić?</div>
        <div className="lf-type-grid" role="group" aria-label="Typ ogłoszenia">
          {visibleTypes.map((typeKey) => {
            const active = form.listingType === typeKey;
            return (
              <button
                key={typeKey}
                type="button"
                disabled={isEdit}
                aria-pressed={active}
                className={`lf-type-card ${active ? "active" : ""}`}
                onClick={() => onListingTypeChange(typeKey)}
              >
                <span className="lf-type-title">{LISTING_TYPE_LABELS[typeKey]}</span>
                <span className="lf-type-desc">{TYPE_DESCRIPTIONS[typeKey]}</span>
              </button>
            );
          })}
        </div>
        {isEdit && (
          <div className="text-xs text-subtle mt-xs">
            Typ ogłoszenia jest stały po utworzeniu.
          </div>
        )}
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor={`${idPrefix}-title`}>
          Tytuł ogłoszenia *
        </label>
        <input
          id={`${idPrefix}-title`}
          type="text"
          className="auth-input"
          maxLength={160}
          placeholder={TITLE_PLACEHOLDERS[form.listingType] || TITLE_PLACEHOLDERS.PART_WORKING}
          value={form.title}
          onChange={(e) => onFieldChange("title", e.target.value)}
          required
        />
      </div>

      {!isService && (
        <div className="auth-grid-2">
          <div className="field-group">
            <label className="field-label" htmlFor={`${idPrefix}-category`}>
              Kategoria części *
            </label>
            <select
              id={`${idPrefix}-category`}
              className="auth-input"
              value={form.partCategory}
              onChange={(e) => onFieldChange("partCategory", e.target.value)}
            >
              {LISTING_PART_CATEGORY_GROUPS.map((group) => (
                <optgroup key={group.id} label={group.label}>
                  {group.categories.map((catKey) => (
                    <option key={catKey} value={catKey}>
                      {PART_CATEGORY_LABELS[catKey] || catKey}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="field-group">
            <div className="field-label">Stan części *</div>
            <div className="chip-grid" role="group" aria-label="Stan części">
              {allowedConditions.map((condKey) => {
                const selected = form.condition === condKey;
                return (
                  <button
                    key={condKey}
                    type="button"
                    aria-pressed={selected}
                    className={`chip-toggle-btn ${selected ? "active" : ""}`}
                    onClick={() => onFieldChange("condition", condKey)}
                  >
                    {PART_CONDITION_LABELS[condKey] || condKey}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="field-group">
        <div className="flex-between mb-xs">
          <label className="field-label mb-0" htmlFor={`${idPrefix}-description`}>
            Opis (opcjonalnie)
          </label>
          <span className="text-2xs text-subtle">
            {form.description.length}/{MAX_DESCRIPTION_LENGTH}
          </span>
        </div>
        <textarea
          id={`${idPrefix}-description`}
          className="field-textarea"
          maxLength={MAX_DESCRIPTION_LENGTH}
          placeholder={
            isService
              ? "Opisz zakres usługi, obsługiwane sterowniki/układy i warunki realizacji..."
              : "Opisz stan techniczny, przebieg, powód demontażu lub dodatkowe informacje..."
          }
          value={form.description}
          onChange={(e) => onFieldChange("description", e.target.value)}
        />
      </div>
    </div>
  );
}
