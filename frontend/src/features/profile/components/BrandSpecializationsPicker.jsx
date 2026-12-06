export default function BrandSpecializationsPicker({
  vehicleMakes,
  selectedMakeIds,
  onToggleBrand,
}) {
  return (
    <div>
      <div className="field-label mb-sm">
        Obsługiwane marki pojazdów ({selectedMakeIds.length})
      </div>
      <div className="chip-grid">
        {vehicleMakes.map((make) => {
          const selected = selectedMakeIds.includes(make.id);
          return (
            <button
              key={make.id}
              type="button"
              className={`chip-toggle-btn ${selected ? "active" : ""}`}
              aria-pressed={selected}
              onClick={() => onToggleBrand(make.id)}
            >
              {selected ? "✓ " : ""}
              {make.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
