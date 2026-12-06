import { useState } from "react";
import { OEM_REF_TYPE_LABELS } from "../../../config/constants.js";
import { normalizeOemInput } from "../../../shared/utils/index.js";

export default function OemRefsEditor({ oemRefs, onChange }) {
  const [oemInput, setOemInput] = useState("");
  const [refType, setRefType] = useState("OEM_ALT");

  function handleAdd() {
    const cleaned = oemInput.trim();
    const norm = normalizeOemInput(cleaned);
    if (norm.length < 2) return;
    if (oemRefs.length >= 20) return;
    const duplicate = oemRefs.some((item) => normalizeOemInput(item.oem_number) === norm);
    if (duplicate) {
      setOemInput("");
      return;
    }
    onChange([...oemRefs, { oem_number: cleaned, ref_type: refType }]);
    setOemInput("");
  }

  function handleRemove(index) {
    onChange(oemRefs.filter((_, idx) => idx !== index));
  }

  return (
    <div className="form-section-box">
      <div className="field-label mb-xs">Numery zamienników / referencje (opcjonalnie, max 20)</div>

      <div className="inline-add-row">
        <input
          type="text"
          className="auth-input flex-grow-md"
          aria-label="Numer zamiennika lub referencja OEM"
          placeholder="np. 54399700136 lub 03L253056A"
          value={oemInput}
          onChange={(e) => setOemInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd();
            }
          }}
        />
        <select
          className="auth-input oem-ref-type-select"
          aria-label="Typ numeru zamiennika"
          value={refType}
          onChange={(e) => setRefType(e.target.value)}
        >
          {Object.entries(OEM_REF_TYPE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-sm"
          disabled={normalizeOemInput(oemInput).length < 2 || oemRefs.length >= 20}
          onClick={handleAdd}
        >
          + Dodaj numer
        </button>
      </div>

      {oemRefs.length > 0 && (
        <div className="flex-row mt-sm">
          {oemRefs.map((ref, idx) => (
            <span key={`${ref.oem_number}-${idx}`} className="pill-badge pill-blue">
              {ref.oem_number} ({OEM_REF_TYPE_LABELS[ref.ref_type] || ref.ref_type})
              <button
                type="button"
                className="chip-remove-btn"
                aria-label={`Usuń numer ${ref.oem_number}`}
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
