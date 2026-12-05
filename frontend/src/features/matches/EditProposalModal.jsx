import { useState } from "react";
import { matchesApi } from "../../services/api/index.js";
import { Modal } from "../../shared/ui/index.js";
import { mapOfferedItemsToSelector } from "../../shared/utils/index.js";
import { useCatalogItems } from "../../state/catalogContext.js";
import CatalogItemSelector from "../listings/components/CatalogItemSelector.jsx";
import ProposalNoteField from "./components/ProposalNoteField.jsx";

export default function EditProposalModal({ match, listing, onClose, onSaved }) {
  const { items: catalogItems, loading: loadingCatalog, error: catalogError } = useCatalogItems();

  const [offeredItems, setOfferedItems] = useState(() =>
    mapOfferedItemsToSelector(match.offered_items),
  );
  const [note, setNote] = useState(match.note || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const updated = await matchesApi.updateMatch(match.id, {
        offered_items: offeredItems.map((item) => ({
          catalog_item_id: item.catalog_item_id,
          quantity: item.quantity,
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

  const displayError = error || catalogError;

  return (
    <Modal
      title="Zmień wysłaną propozycję"
      subtitle={match.listing_title}
      ariaLabel="Edytuj wysłaną propozycję"
      wide
      onClose={onClose}
    >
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

      {displayError && <div className="alert-box alert-error">{displayError}</div>}

      {loadingCatalog ? (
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

          <ProposalNoteField
            id="edit-proposal-note"
            label="Wiadomość do autora ogłoszenia"
            value={note}
            onChange={setNote}
            placeholder="Opisz proponowany sposób przekazania lub termin..."
            chipsAbove
          />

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
    </Modal>
  );
}
