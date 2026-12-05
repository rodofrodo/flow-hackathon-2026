import { useEffect, useMemo, useState } from "react";
import { catalogApi, matchesApi, skillsApi } from "../services/api";
import CatalogItemSelector from "./CatalogItemSelector";

export default function ProposeExchangeModal({
  listing,
  user,
  onClose,
  onRequireAuth,
  onGoToSkills,
  onProposalSent,
}) {
  const [userSkills, setUserSkills] = useState([]);
  const [catalogItems, setCatalogItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const [offeredItems, setOfferedItems] = useState([]);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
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
    const requests = [catalogApi.listItems()];
    if (user) {
      requests.push(skillsApi.getMySkills());
    }

    Promise.all(requests)
      .then(([catalogData, skillsData]) => {
        if (!active) return;
        setCatalogItems(Array.isArray(catalogData) ? catalogData : []);
        setUserSkills(Array.isArray(skillsData) ? skillsData : []);
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się załadować danych wymiany.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const matchingSkills = useMemo(() => {
    const wantingIds = new Set((listing.wanting || []).map((item) => Number(item.id)));
    return userSkills.filter(
      (skill) => skill.is_active !== false && wantingIds.has(Number(skill.catalog_item_id)),
    );
  }, [listing, userSkills]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!user) {
      onRequireAuth();
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        offered_items: offeredItems.map((item) => ({
          catalog_item_id: item.catalog_item_id,
          quantity: item.quantity,
        })),
        note: note.trim(),
      };
      const created = await matchesApi.proposeMatch(listing.id, payload);
      await onProposalSent(created);
    } catch (err) {
      setError(err.message || "Nie udało się wysłać propozycji wymiany.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Zaproponuj wymianę"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content">
        <div className="panel-card-header">
          <div>
            <h3>Zaproponuj wymianę</h3>
            <p className="app-subtitle">{listing.title}</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            ✕ Zamknij
          </button>
        </div>

        {/* Podsumowanie ogłoszenia */}
        <div
          style={{
            backgroundColor: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            padding: "12px",
            marginBottom: "14px",
            fontSize: "13px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
            <span>
              Autor: <strong>{listing.author?.name}</strong> •{" "}
              {listing.availability_mode === "STRICT"
                ? `⏰ STRICT (${listing.available_from} – ${listing.available_until})`
                : "🕒 FLEXIBLE"}
            </span>
            <span className="pill-badge pill-blue">
              Aktualne dopasowanie: {listing.match_score} pkt
            </span>
          </div>

          {listing.partner_boost?.is_sponsored && (
            <div style={{ marginTop: "8px", color: "#92400e", fontWeight: 600 }}>
              ⭐ {listing.partner_boost.label} ({listing.partner_boost.sponsor_name} • ×
              {listing.partner_boost.point_multiplier})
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
        ) : loading ? (
          <div>Ładowanie Twoich umiejętności i katalogu...</div>
        ) : (
          <form onSubmit={handleSubmit}>
            {error && <div className="alert-box alert-error">{error}</div>}

            {/* Automatycznie wliczane umiejętności z profilu */}
            <div className="alert-box alert-success" style={{ marginBottom: "14px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginBottom: "6px",
                }}
              >
                <strong>⚡ Umiejętności z profilu wliczane automatycznie przez backend</strong>
                <button type="button" className="btn btn-sm" onClick={onGoToSkills}>
                  Edytuj umiejętności
                </button>
              </div>

              {matchingSkills.length > 0 ? (
                <ul style={{ margin: "4px 0 0 0", paddingLeft: "18px" }}>
                  {matchingSkills.map((skill) => (
                    <li key={skill.catalog_item_id}>
                      <strong>{skill.name}</strong> — poziom {skill.proficiency_level}/5 (pokrywa
                      potrzeby autora)
                    </li>
                  ))}
                </ul>
              ) : (
                <div style={{ color: "#334155" }}>
                  Żadna z Twoich aktywnych umiejętności nie pokrywa bezpośrednio wymagań tego
                  ogłoszenia — możesz uzupełnić ofertę przedmiotami lub usługami z katalogu
                  poniżej.
                </div>
              )}
            </div>

            {/* Pakiet zasobów dodawany do propozycji */}
            <div style={{ marginBottom: "14px" }}>
              <CatalogItemSelector
                title="Twój pakiet przedmiotów / zasobów do propozycji (opcjonalnie)"
                variant="wanting"
                catalogItems={catalogItems}
                selectedItems={offeredItems}
                onChange={setOfferedItems}
                showWeight={false}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="proposal-note">
                Wiadomość dla autora (opcjonalnie)
              </label>
              <textarea
                id="proposal-note"
                className="field-textarea"
                placeholder="Np. Mogę podjechać w sobotę o 9:00 i pomóc przy elektryce..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button type="button" className="btn" onClick={onClose}>
                Anuluj
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "Wysyłanie..." : "Wyślij propozycję wymiany"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
