import {
  CAPABILITY_CATEGORY_LABELS,
  CAPABILITY_CODE_LABELS,
  PROFICIENCY_LEVEL_LABELS,
} from "../../../config/constants.js";

export default function CapabilityCategoryGroup({
  category,
  capabilities,
  selectedCaps,
  onToggleCapability,
  onUpdateCapabilityField,
}) {
  return (
    <div className="capability-group-box">
      <div className="text-sm font-bold mb-xs">
        {CAPABILITY_CATEGORY_LABELS[category] || category}
      </div>
      <div className="chip-grid">
        {capabilities.map((cap) => {
          const activeEntry = selectedCaps[cap.id];
          const isSelected = Boolean(activeEntry);
          const capLabel = CAPABILITY_CODE_LABELS[cap.code] || cap.code;

          return (
            <div
              key={cap.id}
              className={`capability-item-card ${isSelected ? "selected" : ""}`}
            >
              <div className="flex-between">
                <button
                  type="button"
                  className={`chip-toggle-btn ${isSelected ? "active" : ""}`}
                  aria-pressed={isSelected}
                  onClick={() => onToggleCapability(cap.id)}
                >
                  {isSelected ? "✓ " : "+ "}
                  {capLabel}
                </button>
              </div>

              {isSelected && (
                <div className="capability-controls-row">
                  <select
                    className="auth-input auth-input-compact"
                    aria-label={`Poziom biegłości dla ${capLabel}`}
                    value={activeEntry.proficiency_level}
                    onChange={(e) =>
                      onUpdateCapabilityField(cap.id, {
                        proficiency_level: Number(e.target.value),
                      })
                    }
                  >
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {PROFICIENCY_LEVEL_LABELS[lvl]}
                      </option>
                    ))}
                  </select>

                  <label className="inline-checkbox">
                    <input
                      type="checkbox"
                      checked={activeEntry.is_active}
                      onChange={(e) =>
                        onUpdateCapabilityField(cap.id, { is_active: e.target.checked })
                      }
                    />
                    <span>Aktywna w tle</span>
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
