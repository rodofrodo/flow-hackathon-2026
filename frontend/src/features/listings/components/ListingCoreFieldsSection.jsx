import {
  CAPABILITY_CATEGORY_LABELS,
  CAPABILITY_CODE_LABELS,
  LEGACY_HIDDEN_CAPABILITY_CODES,
  LISTING_PART_CATEGORY_GROUPS,
  MAX_DESCRIPTION_LENGTH,
  PART_CATEGORY_LABELS,
} from "../../../config/constants.js";

const OFFER_KIND_OPTIONS = [
  {
    key: "PART",
    title: "Część samochodowa",
    description: "Nowa, używana, po regeneracji lub uszkodzona",
  },
  {
    key: "SERVICE",
    title: "Usługa motoryzacyjna",
    description: "Diagnostyka, regeneracja, naprawa lub serwis",
  },
];

function groupCapabilities(capabilities) {
  const groups = new Map();
  for (const cap of capabilities) {
    if (!cap || LEGACY_HIDDEN_CAPABILITY_CODES.includes(cap.code)) continue;
    const category = cap.category || "OTHER";
    if (!groups.has(category)) {
      groups.set(category, []);
    }
    groups.get(category).push(cap);
  }
  return Array.from(groups.entries()).map(([category, items]) => ({
    category,
    label: CAPABILITY_CATEGORY_LABELS[category] || category,
    items,
  }));
}

export default function ListingCoreFieldsSection({
  form,
  capabilities = [],
  isEdit,
  idPrefix,
  onFieldChange,
  onListingTypeChange,
}) {
  const isService = form.listingType === "SERVICE";
  const capabilityGroups = isService ? groupCapabilities(capabilities) : [];

  return (
    <div className="stack-md">
      <div>
        <div className="field-label mb-xs">Co chcesz wystawić?</div>
        <div className="lf-type-grid" role="group" aria-label="Rodzaj ogłoszenia">
          {OFFER_KIND_OPTIONS.map((opt) => {
            const active = opt.key === "SERVICE" ? isService : !isService;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={isEdit}
                aria-pressed={active}
                className={`lf-type-card ${active ? "active" : ""}`}
                onClick={() => onListingTypeChange(opt.key)}
              >
                <span className="lf-type-title">{opt.title}</span>
                <span className="lf-type-desc">{opt.description}</span>
              </button>
            );
          })}
        </div>
        {isEdit && (
          <div className="text-xs text-subtle mt-xs">
            Rodzaj ogłoszenia (część / usługa) jest stały po utworzeniu.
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
          placeholder={
            isService
              ? "np. Kodowanie sterowników ECU i adaptacje VAG (Gliwice / wysyłkowo)"
              : "np. Turbosprężarka po regeneracji 2.0 TDI CFFB (03L253010G)"
          }
          value={form.title}
          onChange={(e) => onFieldChange("title", e.target.value)}
          required
        />
      </div>

      {isService ? (
        <div className="field-group">
          <label className="field-label" htmlFor={`${idPrefix}-service-type`}>
            Rodzaj usługi
          </label>
          <select
            id={`${idPrefix}-service-type`}
            className="auth-input"
            value={form.checklist?.service_type || ""}
            onChange={(e) =>
              onFieldChange("checklist", {
                ...form.checklist,
                service_type: e.target.value,
              })
            }
          >
            <option value="">Inna usługa motoryzacyjna</option>
            {capabilityGroups.map((group) => (
              <optgroup key={group.category} label={group.label}>
                {group.items.map((cap) => (
                  <option key={cap.id} value={cap.code}>
                    {CAPABILITY_CODE_LABELS[cap.code] || cap.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      ) : (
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
      )}

      <div className="field-group">
        <div className="flex-between mb-xs">
          <label className="field-label mb-0" htmlFor={`${idPrefix}-description`}>
            Opis ogłoszenia (opcjonalnie)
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
              : "Opisz ogólne informacje o części, zastosowanie lub historię montażu..."
          }
          value={form.description}
          onChange={(e) => onFieldChange("description", e.target.value)}
        />
      </div>
    </div>
  );
}
