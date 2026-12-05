import { useMemo, useState } from "react";
import { CATALOG_TYPE_LABELS } from "../data/catalogItems";

const WEIGHT_OPTIONS = [
  { value: 1.0, label: "Standardowy (×1.0)" },
  { value: 1.25, label: "Ważny (×1.25)" },
  { value: 1.5, label: "Kluczowy (×1.5)" },
];

export default function CatalogItemSelector({
  title,
  variant = "offering",
  catalogItems,
  selectedItems,
  onChange,
  showWeight = true,
}) {
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [weight, setWeight] = useState(1.0);

  const filteredCatalog = useMemo(() => {
    const chosenIds = new Set(selectedItems.map((item) => Number(item.catalog_item_id)));
    const q = searchQuery.trim().toLowerCase();
    return catalogItems.filter((item) => {
      if (chosenIds.has(item.id)) return false;
      if (typeFilter !== "ALL" && item.type !== typeFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalogItems, selectedItems, typeFilter, searchQuery]);

  const effectiveSelectedId = useMemo(() => {
    if (filteredCatalog.some((item) => String(item.id) === selectedId)) {
      return selectedId;
    }
    return filteredCatalog.length > 0 ? String(filteredCatalog[0].id) : "";
  }, [filteredCatalog, selectedId]);

  function handleAdd() {
    const id = Number(effectiveSelectedId);
    if (!id) return;
    const item = catalogItems.find((entry) => entry.id === id);
    if (!item) return;

    const safeQty = Math.max(1, Number(quantity) || 1);
    onChange([
      ...selectedItems,
      {
        catalog_item_id: item.id,
        name: item.name,
        type: item.type,
        unit: item.defaultUnit || "szt.",
        quantity: safeQty,
        weight: Number(weight) || 1.0,
      },
    ]);
    setQuantity(1);
  }

  function handleItemFieldChange(catalogItemId, field, value) {
    onChange(
      selectedItems.map((item) =>
        item.catalog_item_id === catalogItemId ? { ...item, [field]: value } : item,
      ),
    );
  }

  function handleRemove(catalogItemId) {
    onChange(selectedItems.filter((item) => item.catalog_item_id !== catalogItemId));
  }

  const isOffering = variant === "offering";
  const headingColor = isOffering ? "#166534" : "#1e40af";

  return (
    <div className={`selector-box ${isOffering ? "offering" : "wanting"}`}>
      <div
        style={{
          fontSize: "12px",
          fontWeight: 700,
          color: headingColor,
          textTransform: "uppercase",
          marginBottom: "10px",
        }}
      >
        {title}
      </div>

      {/* Filtry typu + wyszukiwarka */}
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
        {[
          { id: "ALL", label: "Wszystkie" },
          { id: "SKILL", label: "Umiejętności" },
          { id: "PRODUCE", label: "Plony" },
          { id: "PRODUCT", label: "Produkty" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`btn btn-sm ${typeFilter === tab.id ? "btn-primary" : ""}`}
            onClick={() => setTypeFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}

        <input
          type="text"
          className="field-input"
          style={{ flex: "1 1 160px", padding: "6px 10px" }}
          placeholder="Filtruj po nazwie..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Dodawanie nowego zasobu */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
        <select
          className="field-select"
          style={{ flex: "2 1 220px" }}
          value={effectiveSelectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          disabled={filteredCatalog.length === 0}
        >
          {filteredCatalog.length === 0 ? (
            <option value="">Brak dostępnych pozycji w tym filtrze</option>
          ) : (
            filteredCatalog.map((item) => (
              <option key={item.id} value={item.id}>
                [{CATALOG_TYPE_LABELS[item.type] || item.type}] {item.name} ({item.defaultUnit})
              </option>
            ))
          )}
        </select>

        <input
          type="number"
          min="1"
          step="1"
          className="field-input"
          style={{ width: "90px" }}
          title="Ilość"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />

        {showWeight && (
          <select
            className="field-select"
            style={{ width: "165px" }}
            title="Priorytet dla ogłoszenia"
            value={weight}
            onChange={(e) => setWeight(Number(e.target.value))}
          >
            {WEIGHT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          className={`btn ${isOffering ? "btn-success" : "btn-primary"}`}
          disabled={!effectiveSelectedId}
          onClick={handleAdd}
        >
          + Dodaj
        </button>
      </div>

      {/* Lista wybranych pozycji */}
      {selectedItems.length === 0 ? (
        <p style={{ margin: "10px 0 0 0", fontSize: "13px", color: "#475569" }}>
          Nie wybrano jeszcze żadnych pozycji z katalogu.
        </p>
      ) : (
        <div>
          {selectedItems.map((item) => (
            <div key={item.catalog_item_id} className="selector-item-row">
              <div style={{ flex: "1 1 180px" }}>
                <strong>{item.name}</strong>{" "}
                <span className="pill-badge pill-gray">
                  {CATALOG_TYPE_LABELS[item.type] || item.type}
                </span>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <label style={{ fontSize: "12px", color: "#475569" }}>
                  Ilość ({item.unit}):
                  <input
                    type="number"
                    min="1"
                    className="field-input"
                    style={{ width: "76px", marginLeft: "6px", padding: "4px 8px" }}
                    value={item.quantity}
                    onChange={(e) =>
                      handleItemFieldChange(
                        item.catalog_item_id,
                        "quantity",
                        Math.max(1, Number(e.target.value) || 1),
                      )
                    }
                  />
                </label>

                {showWeight && (
                  <select
                    className="field-select"
                    style={{ width: "155px", padding: "4px 8px" }}
                    value={item.weight}
                    onChange={(e) =>
                      handleItemFieldChange(
                        item.catalog_item_id,
                        "weight",
                        Number(e.target.value),
                      )
                    }
                  >
                    {WEIGHT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleRemove(item.catalog_item_id)}
                >
                  Usuń
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
