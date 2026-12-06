import { useId, useState } from "react";
import {
  CAPABILITY_CODE_LABELS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  WANT_TYPE_LABELS,
} from "../../../config/constants.js";
import { normalizeOemInput } from "../../../shared/utils/index.js";
import { formatWantLabel } from "../listingHelpers.js";

export default function WantsEditor({ wants, capabilities, onChange }) {
  const baseId = useId();
  const [wantType, setWantType] = useState("PART_CATEGORY");
  const [partCategory, setPartCategory] = useState("TURBOCHARGER");
  const [capabilityId, setCapabilityId] = useState("");
  const [oemNumber, setOemNumber] = useState("");
  const [desiredCondition, setDesiredCondition] = useState("");
  const [notes, setNotes] = useState("");

  function handleAdd() {
    if (wants.length >= 10) return;
    const entry = {
      want_type: wantType,
      part_category: wantType === "PART_CATEGORY" ? partCategory : null,
      capability_id: wantType === "CAPABILITY" ? Number(capabilityId || capabilities[0]?.id) : null,
      oem_number: wantType === "OEM" ? normalizeOemInput(oemNumber) : null,
      desired_condition: desiredCondition || null,
      notes: notes.trim(),
      priority_weight: 1.0,
    };

    if (wantType === "OEM" && (!entry.oem_number || entry.oem_number.length < 2)) {
      return;
    }
    if (wantType === "CAPABILITY" && !entry.capability_id) {
      return;
    }

    onChange([...wants, entry]);
    setOemNumber("");
    setNotes("");
    setDesiredCondition("");
  }

  function handleRemove(index) {
    onChange(wants.filter((_, idx) => idx !== index));
  }

  const effectiveCapId = capabilityId || String(capabilities[0]?.id || "");
  const canAdd =
    wants.length < 10 &&
    (wantType !== "OEM" || normalizeOemInput(oemNumber).length >= 2) &&
    (wantType !== "CAPABILITY" || Boolean(effectiveCapId));

  return (
    <div className="form-section-box">
      <div className="field-label mb-xs">Czego szukasz w zamian (opcjonalnie, max 10)</div>

      <div className="auth-grid-2">
        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-type`}>
            Typ oczekiwania
          </label>
          <select
            id={`${baseId}-type`}
            className="auth-input"
            value={wantType}
            onChange={(e) => setWantType(e.target.value)}
          >
            {Object.entries(WANT_TYPE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          {wantType === "PART_CATEGORY" && (
            <>
              <label className="field-label" htmlFor={`${baseId}-category`}>
                Kategoria poszukiwanej części
              </label>
              <select
                id={`${baseId}-category`}
                className="auth-input"
                value={partCategory}
                onChange={(e) => setPartCategory(e.target.value)}
              >
                {Object.entries(PART_CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </>
          )}

          {wantType === "OEM" && (
            <>
              <label className="field-label" htmlFor={`${baseId}-oem`}>
                Numer OEM poszukiwanej części
              </label>
              <input
                id={`${baseId}-oem`}
                type="text"
                className="auth-input"
                placeholder="np. 03L253016T"
                value={oemNumber}
                onChange={(e) => setOemNumber(e.target.value)}
              />
            </>
          )}

          {wantType === "CAPABILITY" && (
            <>
              <label className="field-label" htmlFor={`${baseId}-cap`}>
                Poszukiwana usługa / specjalizacja
              </label>
              <select
                id={`${baseId}-cap`}
                className="auth-input"
                value={effectiveCapId}
                onChange={(e) => setCapabilityId(e.target.value)}
              >
                {capabilities.map((cap) => (
                  <option key={cap.id} value={cap.id}>
                    {CAPABILITY_CODE_LABELS[cap.code] || cap.code}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      <div className="auth-grid-2 mt-sm">
        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-condition`}>
            Preferowany stan (opcjonalnie)
          </label>
          <select
            id={`${baseId}-condition`}
            className="auth-input"
            value={desiredCondition}
            onChange={(e) => setDesiredCondition(e.target.value)}
          >
            <option value="">Dowolny stan</option>
            {Object.entries(PART_CONDITION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-notes`}>
            Uwagi (opcjonalnie)
          </label>
          <div className="inline-add-row">
            <input
              id={`${baseId}-notes`}
              type="text"
              className="auth-input flex-grow-md"
              maxLength={200}
              placeholder="np. może być do regeneracji"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <button type="button" className="btn btn-sm" disabled={!canAdd} onClick={handleAdd}>
              + Dodaj
            </button>
          </div>
        </div>
      </div>

      {wants.length > 0 && (
        <div className="flex-row mt-sm">
          {wants.map((want, idx) => (
            <span key={`${want.want_type}-${idx}`} className="pill-badge pill-green">
              {formatWantLabel(want, capabilities)}
              {want.notes ? ` — ${want.notes}` : ""}
              <button
                type="button"
                className="chip-remove-btn"
                aria-label="Usuń oczekiwanie"
                onClick={() => handleRemove(idx)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
