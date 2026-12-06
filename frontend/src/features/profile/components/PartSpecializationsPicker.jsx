import {
  PART_CATEGORY_LABELS,
  PART_SPECIALIZATION_GROUPS,
} from "../../../config/constants.js";

export default function PartSpecializationsPicker({
  selectedCategories,
  onToggleCategory,
  onToggleGroup,
}) {
  return (
    <div>
      <div className="field-label mb-xs">
        Specjalizacje części i podzespołów ({selectedCategories.length})
      </div>
      <p className="text-xs text-muted mb-sm">
        Wskaż konkretne układy i podzespoły, które naprawiasz, regenerujesz lub skupujesz do
        regeneracji. Kategorie są bezpośrednio powiązane z ogłoszeniami na giełdzie.
      </p>

      <div className="stack-md">
        {PART_SPECIALIZATION_GROUPS.map((group) => {
          const allSelected = group.categories.every((cat) => selectedCategories.includes(cat));
          return (
            <div key={group.id} className="capability-group-box">
              <div className="flex-between mb-xs">
                <span className="text-sm font-bold">{group.label}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onToggleGroup(group.categories, !allSelected)}
                >
                  {allSelected ? "Odznacz grupę" : "Zaznacz grupę"}
                </button>
              </div>
              <div className="chip-grid">
                {group.categories.map((cat) => {
                  const selected = selectedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`chip-toggle-btn ${selected ? "active" : ""}`}
                      aria-pressed={selected}
                      onClick={() => onToggleCategory(cat)}
                    >
                      {selected ? "✓ " : "+ "}
                      {PART_CATEGORY_LABELS[cat] || cat}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
