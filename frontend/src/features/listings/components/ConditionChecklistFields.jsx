import { CHECKLIST_FIELD_LABELS } from "../../../config/constants.js";

function TriStateSelect({ id, label, value, onChange }) {
  const stringVal = value === true ? "true" : value === false ? "false" : "null";
  return (
    <div className="field-group" style={{ marginBottom: 0 }}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className="auth-input"
        value={stringVal}
        onChange={(e) => {
          const raw = e.target.value;
          onChange(raw === "true" ? true : raw === "false" ? false : null);
        }}
      >
        <option value="null">Nie sprawdzono / nie dotyczy</option>
        <option value="true">Tak</option>
        <option value="false">Nie</option>
      </select>
    </div>
  );
}

function BoolCheckbox({ id, label, checked, onChange }) {
  return (
    <label htmlFor={id} className="checklist-bool-card">
      <input
        id={id}
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export default function ConditionChecklistFields({ listingType, checklist, onChange, idPrefix }) {
  function setField(key, val) {
    onChange({
      ...checklist,
      [key]: val,
    });
  }

  return (
    <div className="form-section-box">
      <div className="field-label mb-sm">Checklista stanu technicznego</div>

      {listingType === "PART_CORE" && (
        <div className="stack-md">
          <div className="checklist-grid-2">
            <BoolCheckbox
              id={`${idPrefix}-housing-intact`}
              label={CHECKLIST_FIELD_LABELS.housing_intact}
              checked={checklist.housing_intact}
              onChange={(val) => setField("housing_intact", val)}
            />
            <BoolCheckbox
              id={`${idPrefix}-is-complete`}
              label={CHECKLIST_FIELD_LABELS.is_complete}
              checked={checklist.is_complete}
              onChange={(val) => setField("is_complete", val)}
            />
          </div>

          <div className="checklist-grid-3">
            <TriStateSelect
              id={`${idPrefix}-shaft`}
              label={CHECKLIST_FIELD_LABELS.shaft_or_rotor_free}
              value={checklist.shaft_or_rotor_free ?? null}
              onChange={(val) => setField("shaft_or_rotor_free", val)}
            />
            <TriStateSelect
              id={`${idPrefix}-running`}
              label={CHECKLIST_FIELD_LABELS.removed_from_running_vehicle}
              value={checklist.removed_from_running_vehicle ?? null}
              onChange={(val) => setField("removed_from_running_vehicle", val)}
            />
            <TriStateSelect
              id={`${idPrefix}-contamination`}
              label={CHECKLIST_FIELD_LABELS.oil_or_water_contamination}
              value={checklist.oil_or_water_contamination ?? null}
              onChange={(val) => setField("oil_or_water_contamination", val)}
            />
          </div>
        </div>
      )}

      {listingType === "PART_WORKING" && (
        <div className="stack-md">
          <div className="checklist-grid-3">
            <BoolCheckbox
              id={`${idPrefix}-tested`}
              label={CHECKLIST_FIELD_LABELS.tested_on_bench}
              checked={checklist.tested_on_bench}
              onChange={(val) => setField("tested_on_bench", val)}
            />
            <BoolCheckbox
              id={`${idPrefix}-orig-pkg`}
              label={CHECKLIST_FIELD_LABELS.original_packaging}
              checked={checklist.original_packaging}
              onChange={(val) => setField("original_packaging", val)}
            />
            <BoolCheckbox
              id={`${idPrefix}-minor-wear`}
              label={CHECKLIST_FIELD_LABELS.minor_cosmetic_wear}
              checked={checklist.minor_cosmetic_wear}
              onChange={(val) => setField("minor_cosmetic_wear", val)}
            />
          </div>

          <div className="field-group" style={{ maxWidth: "280px", marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-warranty-days`}>
              {CHECKLIST_FIELD_LABELS.warranty_days}
            </label>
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
          </div>
        </div>
      )}

      {listingType === "SERVICE" && (
        <div className="stack-md">
          <div className="checklist-grid-2">
            <BoolCheckbox
              id={`${idPrefix}-invoice`}
              label={CHECKLIST_FIELD_LABELS.provides_invoice}
              checked={checklist.provides_invoice}
              onChange={(val) => setField("provides_invoice", val)}
            />
            <BoolCheckbox
              id={`${idPrefix}-mobile`}
              label={CHECKLIST_FIELD_LABELS.mobile_service}
              checked={checklist.mobile_service}
              onChange={(val) => setField("mobile_service", val)}
            />
          </div>

          <div className="auth-grid-2">
            <div className="field-group" style={{ marginBottom: 0 }}>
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

            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label" htmlFor={`${idPrefix}-warranty-months`}>
                {CHECKLIST_FIELD_LABELS.warranty_months}
              </label>
              <input
                id={`${idPrefix}-warranty-months`}
                type="number"
                min={0}
                max={36}
                className="auth-input"
                placeholder="np. 12"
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
