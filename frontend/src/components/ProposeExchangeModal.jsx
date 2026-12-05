import { useEffect, useMemo, useState } from "react";
import { catalogApi, matchesApi, skillsApi } from "../services/api";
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
          <div style={{ minWidth: 0, flex: "1 1 240px" }}>
            <h3 style={{ fontSize: "20px", marginBottom: "4px" }}>Zaproponuj wymianę</h3>
            <p className="app-subtitle">{listing.title}</p>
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

        {/* Podsumowanie ogłoszenia */}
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
              Autor: <strong>{listing.author?.name}</strong> •{" "}
              {listing.availability_mode === "STRICT"
                ? `⏰ Okno czasowe: ${listing.available_from} – ${listing.available_until}`
                : "🕒 Elastyczny termin"}
            </span>
            <span className="match-score-pill">{listing.match_score} pkt dopasowania</span>
          </div>

          {listing.partner_boost?.is_sponsored && (
            <div style={{ marginTop: "8px", color: "#92400e", fontWeight: 600 }}>
              ⭐ {listing.partner_boost.label} ({listing.partner_boost.sponsor_name} • ×
              {listing.partner_boost.point_multiplier})
            </div>
          )}

          {wantingCount > 0 && (
            <div className="proposal-mini-tags">
              <span style={{ fontSize: "12px", color: "#64748b", alignSelf: "center" }}>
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
        ) : loading ? (
          <div className="alert-box alert-info">Ładowanie Twoich umiejętności i zasobów...</div>
        ) : (
          <form onSubmit={handleSubmit}>
            {error && <div className="alert-box alert-error">{error}</div>}

            {/* Automatycznie wliczane umiejętności z profilu */}
            <div className="proposal-skills-banner">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginBottom: "8px",
                }}
              >
                <strong style={{ fontSize: "14px", color: "#166534" }}>
                  ⚡ Twoje umiejętności wliczane automatycznie
                </strong>
                <button type="button" className="btn btn-sm" onClick={onGoToSkills}>
                  Edytuj umiejętności
                </button>
              </div>

              {matchingSkills.length > 0 ? (
                <>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "6px" }}>
                    {matchingSkills.map((skill) => (
                      <span key={skill.catalog_item_id} className="pill-badge pill-green">
                        ✓ {skill.name} · poziom {skill.proficiency_level}/5
                      </span>
                    ))}
                  </div>
                  <div style={{ fontSize: "12px", color: "#166534" }}>
                    Pokrywasz {matchingSkills.length} z {wantingCount || matchingSkills.length}{" "}
                    potrzeb autora samymi umiejętnościami z profilu.
                  </div>
                </>
              ) : (
                <div style={{ fontSize: "13px", color: "#334155" }}>
                  Żadna z Twoich aktywnych umiejętności nie pokrywa bezpośrednio wymagań tego
                  ogłoszenia — możesz dodać pasujące zasoby z listy poniżej.
                </div>
              )}
            </div>

            {/* Pakiet zasobów dodawany do propozycji */}
            <div style={{ marginBottom: "14px" }}>
              <CatalogItemSelector
                title="Dodatkowe zasoby do wymiany (opcjonalnie)"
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
                }}
              >
                <label className="field-label" htmlFor="proposal-note">
                  Wiadomość do autora (opcjonalnie)
                </label>
                <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
                  {note.length} / 280
                </span>
              </div>
              <textarea
                id="proposal-note"
                className="field-textarea"
                maxLength={280}
                placeholder="Np. Mogę podjechać w sobotę o 9:00 i pomóc przy elektryce..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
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
            </div>

            <div className="modal-footer-bar">
              <span style={{ fontSize: "13px", color: "#475569" }}>
                Umiejętności: <strong>{matchingSkills.length}</strong> • Dodane zasoby:{" "}
                <strong>{offeredItems.length}</strong>
              </span>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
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
      </div>
    </div>
  );
}
