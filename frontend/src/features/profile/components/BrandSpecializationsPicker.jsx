import { BRAND_GROUPS } from "../../../config/constants.js";

export default function BrandSpecializationsPicker({
  vehicleMakes,
  selectedMakeIds,
  onToggleBrand,
  onSetGroupBrands,
}) {
  const makesByCode = new Map(vehicleMakes.map((make) => [make.code, make]));
  const universalMake = makesByCode.get("UNIVERSAL") || null;
  const isUniversalSelected = universalMake
    ? selectedMakeIds.includes(universalMake.id)
    : false;

  const groupedCodes = new Set(BRAND_GROUPS.flatMap((group) => group.codes));
  const extraMakes = vehicleMakes.filter(
    (make) => make.code !== "UNIVERSAL" && !groupedCodes.has(make.code),
  );

  const concreteSelectedCount = selectedMakeIds.filter(
    (id) => !universalMake || id !== universalMake.id,
  ).length;

  return (
    <div>
      <div className="flex-between mb-xs">
        <div className="field-label">
          Segment marek pojazdów ({isUniversalSelected ? "Wielomarkowy" : concreteSelectedCount})
        </div>
        {universalMake && (
          <button
            type="button"
            className={`chip-toggle-btn ${isUniversalSelected ? "active" : ""}`}
            aria-pressed={isUniversalSelected}
            onClick={() => onToggleBrand(universalMake.id)}
          >
            {isUniversalSelected ? "✓ " : "+ "}
            Warsztat wielomarkowy (wszystkie marki)
          </button>
        )}
      </div>

      <p className="text-xs text-muted mb-sm">
        Wybierz grupy marek lub pojedynczych producentów, w których specjalizuje się Twój zakład.
      </p>

      <div className="stack-md">
        {BRAND_GROUPS.map((group) => {
          const groupMakes = group.codes
            .map((code) => makesByCode.get(code))
            .filter(Boolean);
          if (groupMakes.length === 0) return null;
          const groupIds = groupMakes.map((m) => m.id);
          const allSelected = groupIds.every((id) => selectedMakeIds.includes(id));

          return (
            <div key={group.id} className="capability-group-box">
              <div className="flex-between mb-xs">
                <span className="text-sm font-bold">{group.label}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onSetGroupBrands(groupIds, !allSelected)}
                >
                  {allSelected ? "Odznacz grupę" : "Zaznacz grupę"}
                </button>
              </div>
              <div className="chip-grid">
                {groupMakes.map((make) => {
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
        })}

        {extraMakes.length > 0 && (
          <div className="capability-group-box">
            <div className="text-sm font-bold mb-xs">Pozostałe marki</div>
            <div className="chip-grid">
              {extraMakes.map((make) => {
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
        )}
      </div>
    </div>
  );
}
