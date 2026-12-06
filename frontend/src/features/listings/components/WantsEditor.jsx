import { useState } from "react";
import {
  CAPABILITY_CODE_LABELS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  WANT_TYPE_LABELS,
} from "../../../config/constants.js";
import { normalizeOemInput } from "../../../shared/utils/index.js";

export default function WantsEditor({ wants, capabilities, onChange }) {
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

  function describeWant(want) {
    if (want.want_type === "PART_CATEGORY") {
      return PART_CATEGORY_LABELS[want.part_category] || want.part_category;
    }
    if (want.want_type === "OEM") {
      return `OEM: ${want.oem_number}`;
    }
    const foundCap = capabilities.find((c) => Number(c.id) === Number(want.capability_id));
    return foundCap ? CAPABILITY_CODE_LABELS[foundCap.code] || foundCap.code : `Usługa #${want.capability_id}`;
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
        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label" htmlFor="want-type-select">
            Typ oczekiwania
          </label>
          <select
            id="want-type-select"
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

        <div className="field-group" style={{ marginBottom: 0 }}>
          {wantType === "PART_CATEGORY" && (
            <>
              <label className="field-label" htmlFor="want-category-select">
                Kategoria poszukiwanej części
              </label>
              <select
                id="want-category-select"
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
              <label className="field-label" htmlFor="want-oem-input">
                Numer OEM poszukiwanej części
              </label>
              <input
                id="want-oem-input"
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
              <label className="field-label" htmlFor="want-cap-select">
                Poszukiwana usługa / specjalizacja
              </label>
              <select
                id="want-cap-select"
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
        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label" htmlFor="want-condition-select">
            Preferowany stan (opcjonalnie)
          </label>
          <select
            id="want-condition-select"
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

        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label" htmlFor="want-notes-input">
            Uwagi (opcjonalnie)
          </label>
          <div className="inline-add-row">
            <input
              id="want-notes-input"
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
              {describeWant(want)}
              {want.desired_condition
                ? ` (${PART_CONDITION_LABELS[want.desired_condition] || want.desired_condition})`
                : ""}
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
