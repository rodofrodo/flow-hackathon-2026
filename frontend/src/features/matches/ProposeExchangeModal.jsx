import { useMemo, useState } from "react";
import { matchesApi } from "../../services/api/index.js";
import { Modal } from "../../shared/ui/index.js";
import { useCatalogItems } from "../../state/catalogContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import CatalogItemSelector from "../listings/components/CatalogItemSelector.jsx";
import ProposalNoteField from "./components/ProposalNoteField.jsx";

export default function ProposeExchangeModal({
  listing,
  user,
  onClose,
  onRequireAuth,
  onGoToSkills,
  onProposalSent,
}) {
  const { items: catalogItems, loading: loadingCatalog, error: catalogError } = useCatalogItems();
  const { userSkills } = useWorkspace();

  const [offeredItems, setOfferedItems] = useState([]);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const matchingSkills = useMemo(() => {
    const wantingIds = new Set((listing.wanting || []).map((item) => Number(item.id)));
    return userSkills.filter(
      (skill) => skill.is_active !== false && wantingIds.has(Number(skill.catalog_item_id)),
    );
  }, [listing, userSkills]);

  const wantingCount = (listing.wanting || []).length;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!user) {
      onRequireAuth();
      return;
    }

    setSubmitting(true);
    try {
      const created = await matchesApi.proposeMatch(listing.id, {
        offered_items: offeredItems.map((item) => ({
          catalog_item_id: item.catalog_item_id,
          quantity: item.quantity,
        })),
        note: note.trim(),
      });
      await onProposalSent(created);
    } catch (err) {
      setError(err.message || "Nie udało się wysłać propozycji wymiany.");
    } finally {
      setSubmitting(false);
    }
  }

  const displayError = error || catalogError;

  return (
    <Modal title="Zaproponuj wymianę" subtitle={listing.title} onClose={onClose}>
      <div className="proposal-summary-card">
        <div className="flex-between">
          <span className="text-secondary">
            Autor: <strong>{listing.author?.name}</strong> •{" "}
            {listing.availability_mode === "STRICT"
              ? `⏰ Okno czasowe: ${listing.available_from} – ${listing.available_until}`
              : "🕒 Elastyczny termin"}
          </span>
          <span className="match-score-pill">{listing.match_score} pkt dopasowania</span>
        </div>

        {listing.partner_boost?.is_sponsored && (
          <div className="mt-sm" style={{ color: "var(--color-warn)", fontWeight: 600 }}>
            ⭐ {listing.partner_boost.label} ({listing.partner_boost.sponsor_name} • ×
            {listing.partner_boost.point_multiplier})
          </div>
        )}

        {wantingCount > 0 && (
          <div className="proposal-mini-tags">
            <span className="text-xs text-subtle" style={{ alignSelf: "center" }}>
              Autor szuka:
            </span>
            {(listing.wanting || []).map((item) => (
              <span key={item.id} className="pill-badge pill-blue">
                {item.name} ({item.quantity})
              </span>
            ))}
          </div>
        )}
      </div>

      {!user ? (
        <div>
          <div className="alert-box alert-info">
            Zaloguj się, aby wysłać propozycję wymiany z automatycznym wliczeniem Twoich
            wbudowanych umiejętności.
          </div>
          <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
            Przejdź do logowania
          </button>
        </div>
      ) : loadingCatalog ? (
        <div className="alert-box alert-info">Ładowanie Twoich umiejętności i zasobów...</div>
      ) : (
        <form onSubmit={handleSubmit}>
          {displayError && <div className="alert-box alert-error">{displayError}</div>}

          <div className="proposal-skills-banner">
            <div className="flex-between mb-sm">
              <strong className="text-success-bold" style={{ fontSize: "14px" }}>
                ⚡ Twoje umiejętności wliczane automatycznie
              </strong>
              <button type="button" className="btn btn-sm" onClick={onGoToSkills}>
                Edytuj umiejętności
              </button>
            </div>

            {matchingSkills.length > 0 ? (
              <>
                <div className="flex-row-sm mb-xs">
                  {matchingSkills.map((skill) => (
                    <span key={skill.catalog_item_id} className="pill-badge pill-green">
                      ✓ {skill.name} · poziom {skill.proficiency_level}/5
                    </span>
                  ))}
                </div>
                <div className="text-xs" style={{ color: "var(--color-success)" }}>
                  Pokrywasz {matchingSkills.length} z {wantingCount || matchingSkills.length}{" "}
                  potrzeb autora samymi umiejętnościami z profilu.
                </div>
              </>
            ) : (
              <div className="text-sm text-secondary">
                Żadna z Twoich aktywnych umiejętności nie pokrywa bezpośrednio wymagań tego
                ogłoszenia — możesz dodać pasujące zasoby z listy poniżej.
              </div>
            )}
          </div>

          <div className="mb-md">
            <CatalogItemSelector
              title="Dodatkowe zasoby do wymiany (opcjonalnie)"
              variant="wanting"
              catalogItems={catalogItems}
              selectedItems={offeredItems}
              onChange={setOfferedItems}
              showWeight={false}
            />
          </div>

          <ProposalNoteField
            id="proposal-note"
            label="Wiadomość do autora (opcjonalnie)"
            value={note}
            onChange={setNote}
            placeholder="Np. Mogę podjechać w sobotę o 9:00 i pomóc przy elektryce..."
          />

          <div className="modal-footer-bar">
            <span className="text-sm text-muted">
              Umiejętności: <strong>{matchingSkills.length}</strong> • Dodane zasoby:{" "}
              <strong>{offeredItems.length}</strong>
            </span>

            <div className="flex-row">
              <button type="button" className="btn" onClick={onClose}>
                Anuluj
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "Wysyłanie..." : "Wyślij propozycję"}
              </button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
