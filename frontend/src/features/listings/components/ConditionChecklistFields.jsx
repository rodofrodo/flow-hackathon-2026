const PART_STATE_OPTIONS = [
  {
    id: "NEW",
    label: "Nowy",
    listingType: "PART_WORKING",
    condition: "NEW_DEAD_STOCK",
    placeholder: "np. Fabrycznie nowa, oryginalne opakowanie producenta, leżak magazynowy...",
  },
  {
    id: "USED",
    label: "Używany",
    listingType: "PART_WORKING",
    condition: "USED_WORKING",
    placeholder: "np. Zdemontowana ze sprawnego auta, bez luzów, drobne ślady użytkowania...",
  },
  {
    id: "REGEN",
    label: "Po regeneracji",
    listingType: "PART_WORKING",
    condition: "REMANUFACTURED",
    placeholder: "np. Po pełnej regeneracji na stole probierczym, dołączony wydruk parametrów...",
  },
  {
    id: "DAMAGED",
    label: "Uszkodzony",
    listingType: "PART_CORE",
    condition: "CORE_COMPLETE",
    placeholder: "np. Korpus cały bez pęknięć, wyczuwalny luz osiowy lub błąd nastawnika...",
  },
];

const LEAD_TIME_PRESETS = [
  { label: "Ten sam dzień", value: 0 },
  { label: "1–2 dni", value: 2 },
  { label: "3–5 dni", value: 5 },
  { label: "7 dni", value: 7 },
];

const SERVICE_WARRANTY_PRESETS = [
  { label: "Brak", value: null },
  { label: "3 mies.", value: 3 },
  { label: "6 mies.", value: 6 },
  { label: "12 mies.", value: 12 },
];

function ToggleChip({ label, checked, onToggle }) {
  const active = checked === true;
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`lf-check-chip ${active ? "active" : ""}`}
      onClick={() => onToggle(!active)}
    >
      <span className="lf-check-box" aria-hidden="true">
        {active ? "✓" : ""}
      </span>
      <span>{label}</span>
    </button>
  );
}

function getActivePartStateId(listingType, condition) {
  if (listingType === "PART_CORE") return "DAMAGED";
  if (condition === "NEW_DEAD_STOCK") return "NEW";
  if (condition === "REMANUFACTURED") return "REGEN";
  return "USED";
}

export default function ConditionChecklistFields({
  listingType,
  condition,
  checklist,
  onChange,
  onPartStateChange,
  idPrefix,
}) {
  function setField(key, val) {
    onChange({ ...checklist, [key]: val });
  }

  if (listingType === "SERVICE") {
    return (
      <div className="stack-md">
        <div className="lf-warranty-row">
          <div className="lf-warranty-presets-col">
            <span className="field-label">Czas realizacji (opcjonalnie)</span>
            <div className="lf-segmented lf-segmented-compact">
              {LEAD_TIME_PRESETS.map((opt) => {
                const isActive =
                  checklist.estimated_lead_time_days != null &&
                  Number(checklist.estimated_lead_time_days) === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={isActive}
                    className={`lf-segmented-btn ${isActive ? "active" : ""}`}
                    onClick={() => setField("estimated_lead_time_days", opt.value)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lf-warranty-custom-col">
            <label className="field-label" htmlFor={`${idPrefix}-lead-time`}>
              Własny termin
            </label>
            <div className="lf-input-unit">
              <input
                id={`${idPrefix}-lead-time`}
                type="number"
                min={0}
                max={90}
                className="auth-input"
                placeholder="np. 2"
                value={checklist.estimated_lead_time_days ?? ""}
                onChange={(e) =>
                  setField(
                    "estimated_lead_time_days",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              />
              <span className="lf-input-unit-suffix">dni</span>
            </div>
          </div>
        </div>

        <div className="lf-warranty-row">
          <div className="lf-warranty-presets-col">
            <span className="field-label">Gwarancja na usługę (opcjonalnie)</span>
            <div className="lf-segmented lf-segmented-compact">
              {SERVICE_WARRANTY_PRESETS.map((opt) => {
                const isActive =
                  opt.value === null
                    ? checklist.warranty_months == null || checklist.warranty_months === 0
                    : Number(checklist.warranty_months) === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={isActive}
                    className={`lf-segmented-btn ${isActive ? "active" : ""}`}
                    onClick={() => setField("warranty_months", opt.value)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lf-warranty-custom-col">
            <label className="field-label" htmlFor={`${idPrefix}-warranty-months`}>
              Własna liczba mies.
            </label>
            <div className="lf-input-unit">
              <input
                id={`${idPrefix}-warranty-months`}
                type="number"
                min={0}
                max={36}
                className="auth-input"
                placeholder="np. 6"
                value={checklist.warranty_months ?? ""}
                onChange={(e) =>
                  setField(
                    "warranty_months",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              />
              <span className="lf-input-unit-suffix">mies.</span>
            </div>
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">Dodatkowe opcje</span>
          <div className="chip-grid" role="group" aria-label="Warunki usługi">
            <ToggleChip
              label="Wystawiam fakturę VAT"
              checked={checklist.provides_invoice}
              onToggle={(val) => setField("provides_invoice", val)}
            />
            <ToggleChip
              label="Możliwy dojazd do klienta"
              checked={checklist.mobile_service}
              onToggle={(val) => setField("mobile_service", val)}
            />
          </div>
        </div>
      </div>
    );
  }

  const activeStateId = getActivePartStateId(listingType, condition);
  const activeStateMeta =
    PART_STATE_OPTIONS.find((opt) => opt.id === activeStateId) || PART_STATE_OPTIONS[1];

  return (
    <div className="stack-md">
      <div className="field-group">
        <span className="field-label">Stan części *</span>
        <div className="lf-segmented" role="radiogroup" aria-label="Stan techniczny">
          {PART_STATE_OPTIONS.map((opt) => {
            const active = opt.id === activeStateId;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`lf-segmented-btn ${active ? "active" : ""}`}
                onClick={() => onPartStateChange(opt.listingType, opt.condition)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor={`${idPrefix}-condition-notes`}>
          Opis stanu (opcjonalnie)
        </label>
        <textarea
          id={`${idPrefix}-condition-notes`}
          rows={2}
          maxLength={500}
          className="field-textarea lf-condition-notes"
          placeholder={activeStateMeta.placeholder}
          value={checklist.condition_notes || ""}
          onChange={(e) => setField("condition_notes", e.target.value)}
        />
      </div>

      {listingType === "PART_WORKING" && (
        <div className="lf-warranty-row">
          <div className="lf-warranty-presets-col">
            <span className="field-label">Gwarancja rozruchowa (opcjonalnie)</span>
            <div className="lf-segmented lf-segmented-compact">
              {[
                { label: "Brak", value: null },
                { label: "7 dni", value: 7 },
                { label: "14 dni", value: 14 },
                { label: "30 dni", value: 30 },
              ].map((opt) => {
                const isActive =
                  opt.value === null
                    ? checklist.warranty_days == null || checklist.warranty_days === 0
                    : Number(checklist.warranty_days) === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={isActive}
                    className={`lf-segmented-btn ${isActive ? "active" : ""}`}
                    onClick={() => setField("warranty_days", opt.value)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="lf-warranty-custom-col">
            <label className="field-label" htmlFor={`${idPrefix}-warranty-days`}>
              Własna liczba dni
            </label>
            <div className="lf-input-unit">
              <input
                id={`${idPrefix}-warranty-days`}
                type="number"
                min={0}
                max={730}
                className="auth-input"
                placeholder="np. 14"
                value={checklist.warranty_days ?? ""}
                onChange={(e) =>
                  setField("warranty_days", e.target.value === "" ? null : Number(e.target.value))
                }
              />
              <span className="lf-input-unit-suffix">dni</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
