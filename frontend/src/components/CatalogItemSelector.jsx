import { useMemo, useState } from "react";
import { CATALOG_TYPE_LABELS } from "../data/catalogItems";

const WEIGHT_OPTIONS = [
  { value: 1.0, label: "Standardowy" },
  { value: 1.25, label: "Ważny" },
  { value: 1.5, label: "Kluczowy" },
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

  function handleAddChip(item) {
    onChange([
      ...selectedItems,
      {
        catalog_item_id: item.id,
        name: item.name,
        type: item.type,
        unit: item.defaultUnit || "szt.",
        quantity: 1,
        weight: 1.0,
      },
    ]);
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

  return (
    <div className={`resource-picker ${isOffering ? "offering" : "wanting"}`}>
      <div className="resource-picker-header">
        <span className="resource-picker-title">{title}</span>
        <span className={`pill-badge ${isOffering ? "pill-green" : "pill-blue"}`}>
          Wybrano: {selectedItems.length}
        </span>
      </div>

      {/* Filtry typu + wyszukiwarka */}
      <div className="resource-filter-row">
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
          className="auth-input"
          style={{ flex: "1 1 180px", height: "34px", fontSize: "13px" }}
          placeholder="Szukaj zasobu lub usługi..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Klikalne chipy zasobów */}
      {filteredCatalog.length === 0 ? (
        <p style={{ margin: "0 0 10px 0", fontSize: "12px", color: "#64748b" }}>
          Brak pasujących pozycji w tym filtrze.
        </p>
      ) : (
        <div className="catalog-chip-list">
          {filteredCatalog.map((item) => (
            <button
              key={item.id}
              type="button"
              className="catalog-chip"
              onClick={() => handleAddChip(item)}
            >
              + {item.name} · {item.defaultUnit}
            </button>
          ))}
        </div>
      )}

      {/* Wybrane pozycje */}
      {selectedItems.length === 0 ? (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            border: "1px dashed #cbd5e1",
            backgroundColor: "#ffffff",
            fontSize: "13px",
            color: "#64748b",
            textAlign: "center",
          }}
        >
          Kliknij dowolną pozycję powyżej, aby dodać ją do listy.
        </div>
      ) : (
        <div className="selected-resource-list">
          {selectedItems.map((item) => (
            <div key={item.catalog_item_id} className="selected-resource-card">
              <div style={{ flex: "1 1 180px" }}>
                <div style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>
                  {item.name}
                </div>
                <span className="pill-badge pill-gray" style={{ marginTop: "4px" }}>
                  {CATALOG_TYPE_LABELS[item.type] || item.type}
                </span>
              </div>

              <div className="selected-resource-controls">
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <div className="qty-stepper">
                    <button
                      type="button"
                      className="qty-stepper-btn"
                      aria-label={`Zmniejsz ilość dla ${item.name}`}
                      onClick={() =>
                        handleItemFieldChange(
                          item.catalog_item_id,
                          "quantity",
                          Math.max(1, Number(item.quantity) - 1),
                        )
                      }
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="1"
                      className="qty-stepper-input"
                      aria-label={`Ilość dla ${item.name}`}
                      value={item.quantity}
                      onChange={(e) =>
                        handleItemFieldChange(
                          item.catalog_item_id,
                          "quantity",
                          Math.max(1, Number(e.target.value) || 1),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="qty-stepper-btn"
                      aria-label={`Zwiększ ilość dla ${item.name}`}
                      onClick={() =>
                        handleItemFieldChange(
                          item.catalog_item_id,
                          "quantity",
                          (Number(item.quantity) || 1) + 1,
                        )
                      }
                    >
                      +
                    </button>
                  </div>
                  <span className="qty-unit">{item.unit}</span>
                </div>

                {showWeight && (
                  <div className="weight-pills" role="group" aria-label={`Priorytet dla ${item.name}`}>
                    {WEIGHT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`weight-pill ${item.weight === opt.value ? "active" : ""}`}
                        onClick={() => handleItemFieldChange(item.catalog_item_id, "weight", opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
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
