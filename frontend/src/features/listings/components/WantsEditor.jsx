import { useId, useState } from "react";
import {
  CAPABILITY_CODE_LABELS,
  LISTING_PART_CATEGORY_GROUPS,
  PART_CATEGORY_LABELS,
} from "../../../config/constants.js";
import { normalizeOemInput } from "../../../shared/utils/index.js";
import { formatWantLabel } from "../listingHelpers.js";

const WANT_TABS = [
  { key: "PART_CATEGORY", label: "Kategoria" },
  { key: "OEM", label: "Numer OEM" },
  { key: "CAPABILITY", label: "Usługa" },
];

export default function WantsEditor({ wants, capabilities, onChange }) {
  const baseId = useId();
  const [wantType, setWantType] = useState("PART_CATEGORY");
  const [partCategory, setPartCategory] = useState("TURBOCHARGER");
  const [capabilityId, setCapabilityId] = useState("");
  const [oemNumber, setOemNumber] = useState("");
  const [notes, setNotes] = useState("");

  function handleAdd() {
    if (wants.length >= 10) return;
    const entry = {
      want_type: wantType,
      part_category: wantType === "PART_CATEGORY" ? partCategory : null,
      capability_id:
        wantType === "CAPABILITY" ? Number(capabilityId || capabilities[0]?.id) : null,
      oem_number: wantType === "OEM" ? normalizeOemInput(oemNumber) : null,
      desired_condition: null,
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
    <div className="lf-optional-panel stack-sm">
      <div className="chip-grid" role="group" aria-label="Typ oczekiwania">
        {WANT_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={wantType === tab.key}
            className={`chip-toggle-btn ${wantType === tab.key ? "active" : ""}`}
            onClick={() => setWantType(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="auth-grid-2">
        <div className="field-group">
          {wantType === "PART_CATEGORY" && (
            <>
              <label className="field-label" htmlFor={`${baseId}-category`}>
                Kategoria części
              </label>
              <select
                id={`${baseId}-category`}
                className="auth-input"
                value={partCategory}
                onChange={(e) => setPartCategory(e.target.value)}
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
            </>
          )}

          {wantType === "OEM" && (
            <>
              <label className="field-label" htmlFor={`${baseId}-oem`}>
                Numer OEM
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
                Usługa warsztatowa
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

        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-notes`}>
            Krótka uwaga (opcjonalnie)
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
        <div className="flex-row">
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
