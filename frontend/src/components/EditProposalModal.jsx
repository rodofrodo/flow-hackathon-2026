import { useEffect, useState } from "react";
import { catalogApi, matchesApi } from "../services/api";
import CatalogItemSelector from "./CatalogItemSelector";

const QUICK_NOTES = [
  {
    label: "👋 Pasuje mi termin",
    text: "Cześć! Podany termin bardzo mi odpowiada, możemy dogadać szczegóły.",
  },
  {
    label: "📍 Mogę podjechać na miejsce",
    text: "Mogę podjechać osobiście w dogodnej godzinie i odebrać na miejscu.",
  },
  {
    label: "🤝 Chętnie rozliczę usługą",
    text: "Chętnie pomogę swoimi umiejętnościami z profilu w ramach wymiany.",
  },
];

function mapOfferedItems(items) {
  return (Array.isArray(items) ? items : []).map((item) => ({
    catalog_item_id: Number(item.catalog_item_id ?? item.id),
    name: item.name,
    type: item.type || "PRODUCT",
    unit: item.unit || "szt.",
    quantity: Math.max(1, Number(item.quantity) || 1),
    weight: 1.0,
  }));
}

export default function EditProposalModal({ match, listing, onClose, onSaved }) {
  const [catalogItems, setCatalogItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const [offeredItems, setOfferedItems] = useState(() => mapOfferedItems(match.offered_items));
  const [note, setNote] = useState(match.note || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    catalogApi
      .listItems()
      .then((data) => {
        if (active) setCatalogItems(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się załadować słownika zasobów.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const updated = await matchesApi.updateMatch(match.id, {
        offered_items: offeredItems.map((item) => ({
          catalog_item_id: item.catalog_item_id,
          quantity: item.quantity,
          unit: item.unit,
        })),
        note: note.trim(),
      });
      await onSaved(updated);
    } catch (err) {
      setError(err.message || "Nie udało się zapisać zmian propozycji.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Edytuj wysłaną propozycję"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content modal-wide">
        <div className="panel-card-header">
          <div style={{ minWidth: 0, flex: "1 1 240px" }}>
            <h3 style={{ fontSize: "20px", marginBottom: "4px" }}>Zmień wysłaną propozycję</h3>
            <p className="app-subtitle">{match.listing_title}</p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Zamknij okno"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="proposal-summary-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <span style={{ color: "#334155" }}>
              Autor ogłoszenia: <strong>{match.author_name || "Wystawiający"}</strong>
            </span>
            <span className="match-score-pill">Obecnie: {match.match_score} pkt</span>
          </div>

          {listing?.wanting?.length > 0 && (
            <div className="proposal-mini-tags">
              <span style={{ fontSize: "12px", color: "#64748b", alignSelf: "center" }}>
                Autor szuka:
              </span>
              {listing.wanting.map((item) => (
                <span key={item.id} className="pill-badge pill-blue">
                  {item.name} ({item.quantity})
                </span>
              ))}
            </div>
          )}
        </div>

        {match.auto_included_skills?.length > 0 && (
          <div className="proposal-skills-banner">
            <strong style={{ fontSize: "13px", color: "#166534", display: "block", marginBottom: "6px" }}>
              ⚡ Twoje umiejętności automatycznie wliczone
            </strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {match.auto_included_skills.map((skill) => (
                <span key={skill.catalog_item_id} className="pill-badge pill-green">
                  ✓ {skill.name} · poziom {skill.proficiency_level}/5 (+{skill.points} pkt)
                </span>
              ))}
            </div>
          </div>
        )}

        {error && <div className="alert-box alert-error">{error}</div>}

        {loading ? (
          <div className="alert-box alert-info">Ładowanie słownika zasobów...</div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: "14px" }}>
              <CatalogItemSelector
                title="Twoje oferowane zasoby"
                variant="wanting"
                catalogItems={catalogItems}
                selectedItems={offeredItems}
                onChange={setOfferedItems}
                showWeight={false}
              />
            </div>

            <div className="field-group">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <label className="field-label" htmlFor="edit-proposal-note">
                  Wiadomość do autora ogłoszenia
                </label>
                <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
                  {note.length} / 300
                </span>
              </div>

              <div className="prompt-chip-row">
                {QUICK_NOTES.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="prompt-chip"
                    onClick={() => setNote(item.text)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <textarea
                id="edit-proposal-note"
                className="field-textarea"
                maxLength={300}
                placeholder="Opisz proponowany sposób przekazania lub termin..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="modal-footer-bar">
              <span className="hint-pill hint-neutral">
                Wynik punktowy przeliczy się automatycznie
              </span>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button type="button" className="btn" disabled={saving} onClick={onClose}>
                  Anuluj
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Zapisywanie..." : "Zapisz zmiany"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
