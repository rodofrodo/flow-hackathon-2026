import {
  CHECKLIST_FIELD_LABELS,
  ROTATING_PART_CATEGORIES,
} from "../../../config/constants.js";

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

export default function ConditionChecklistFields({
  listingType,
  partCategory,
  checklist,
  onChange,
  idPrefix,
}) {
  function setField(key, val) {
    onChange({ ...checklist, [key]: val });
  }

  const showShaftToggle =
    listingType === "PART_CORE" && ROTATING_PART_CATEGORIES.includes(partCategory);

  return (
    <div className="stack-md">
      {listingType === "PART_CORE" && (
        <div className="chip-grid" role="group" aria-label="Cechy stanu części do regeneracji">
          <ToggleChip
            label={CHECKLIST_FIELD_LABELS.housing_intact}
            checked={checklist.housing_intact}
            onToggle={(val) => setField("housing_intact", val)}
          />
          <ToggleChip
            label={CHECKLIST_FIELD_LABELS.is_complete}
            checked={checklist.is_complete}
            onToggle={(val) => setField("is_complete", val)}
          />
          {showShaftToggle && (
            <ToggleChip
              label={CHECKLIST_FIELD_LABELS.shaft_or_rotor_free}
              checked={checklist.shaft_or_rotor_free}
              onToggle={(val) => setField("shaft_or_rotor_free", val)}
            />
          )}
          <ToggleChip
            label={CHECKLIST_FIELD_LABELS.removed_from_running_vehicle}
            checked={checklist.removed_from_running_vehicle}
            onToggle={(val) => setField("removed_from_running_vehicle", val)}
          />
          <ToggleChip
            label={CHECKLIST_FIELD_LABELS.oil_or_water_contamination}
            checked={checklist.oil_or_water_contamination}
            onToggle={(val) => setField("oil_or_water_contamination", val)}
          />
        </div>
      )}

      {listingType === "PART_WORKING" && (
        <div className="stack-md">
          <div className="chip-grid" role="group" aria-label="Cechy stanu części sprawnej">
            <ToggleChip
              label={CHECKLIST_FIELD_LABELS.tested_on_bench}
              checked={checklist.tested_on_bench}
              onToggle={(val) => setField("tested_on_bench", val)}
            />
            <ToggleChip
              label={CHECKLIST_FIELD_LABELS.original_packaging}
              checked={checklist.original_packaging}
              onToggle={(val) => setField("original_packaging", val)}
            />
            <ToggleChip
              label={CHECKLIST_FIELD_LABELS.minor_cosmetic_wear}
              checked={checklist.minor_cosmetic_wear}
              onToggle={(val) => setField("minor_cosmetic_wear", val)}
            />
          </div>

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
        </div>
      )}

      {listingType === "SERVICE" && (
        <div className="stack-md">
          <div className="chip-grid" role="group" aria-label="Warunki usługi">
            <ToggleChip
              label={CHECKLIST_FIELD_LABELS.provides_invoice}
              checked={checklist.provides_invoice}
              onToggle={(val) => setField("provides_invoice", val)}
            />
            <ToggleChip
              label={CHECKLIST_FIELD_LABELS.mobile_service}
              checked={checklist.mobile_service}
              onToggle={(val) => setField("mobile_service", val)}
            />
          </div>

          <div className="auth-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor={`${idPrefix}-lead-time`}>
                {CHECKLIST_FIELD_LABELS.estimated_lead_time_days}
              </label>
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
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`${idPrefix}-warranty-months`}>
                {CHECKLIST_FIELD_LABELS.warranty_months}
              </label>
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
