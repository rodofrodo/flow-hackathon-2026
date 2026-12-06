import {
  CAPABILITY_CATEGORY_LABELS,
  CAPABILITY_CODE_LABELS,
} from "../../../config/constants.js";

export default function CapabilityCategoryGroup({
  category,
  capabilities,
  selectedCaps,
  onToggleCapability,
}) {
  if (capabilities.length === 0) return null;

  return (
    <div className="capability-group-box">
      <div className="text-sm font-bold mb-xs">
        {CAPABILITY_CATEGORY_LABELS[category] || category}
      </div>
      <div className="chip-grid">
        {capabilities.map((cap) => {
          const isSelected = Boolean(selectedCaps[cap.id]);
          const capLabel = CAPABILITY_CODE_LABELS[cap.code] || cap.code;

          return (
            <button
              key={cap.id}
              type="button"
              className={`chip-toggle-btn ${isSelected ? "active" : ""}`}
              aria-pressed={isSelected}
              onClick={() => onToggleCapability(cap.id)}
            >
              {isSelected ? "✓ " : "+ "}
              {capLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
