import { useEffect, useState } from "react";
import { catalogApi, listingsApi } from "../services/api";
import CatalogItemSelector from "./CatalogItemSelector";

function getDefaultStrictRange() {
  const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const end = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const toLocalInput = (date) => {
    const offsetMs = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  };
  return {
    from: toLocalInput(start),
    until: toLocalInput(end),
  };
}

export default function CreateListingForm({ user, onRequireAuth, onListingCreated }) {
  const [catalogItems, setCatalogItems] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pillar, setPillar] = useState("przedmioty");
  const [locationLabel, setLocationLabel] = useState(user?.location?.label || "Gliwice");

  const [offeringItems, setOfferingItems] = useState([]);
  const [wantingItems, setWantingItems] = useState([]);

  const [availabilityMode, setAvailabilityMode] = useState("FLEXIBLE");
  const [availableFrom, setAvailableFrom] = useState(() => getDefaultStrictRange().from);
  const [availableUntil, setAvailableUntil] = useState(() => getDefaultStrictRange().until);
  const [strictCheckNow, setStrictCheckNow] = useState(() => Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    let active = true;
    catalogApi
      .listItems()
      .then((items) => {
        if (active) setCatalogItems(Array.isArray(items) ? items : []);
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się pobrać katalogu zasobów.");
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!user) {
    return (
      <section className="panel-card">
        <div className="panel-card-header">
          <h2>Dodaj nowe ogłoszenie</h2>
        </div>
        <div className="alert-box alert-info">
          Aby wystawić ogłoszenie wymiany, musisz być zalogowany.
        </div>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Przejdź do logowania / rejestracji
        </button>
      </section>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!title.trim()) {
      setError("Podaj tytuł ogłoszenia.");
      return;
    }
    if (offeringItems.length === 0) {
      setError("Dodaj co najmniej jedną pozycję w sekcji „Co oferujesz”.");
      return;
    }
    if (wantingItems.length === 0) {
      setError("Dodaj co najmniej jedną pozycję w sekcji „Czego oczekujesz w zamian”.");
      return;
    }

    let fromIso = null;
    let untilIso = null;

    if (availabilityMode === "STRICT") {
      if (!availableFrom || !availableUntil) {
        setError("W trybie STRICT musisz podać początek oraz koniec okna czasowego.");
        return;
      }
      const fromDate = new Date(availableFrom);
      const untilDate = new Date(availableUntil);
      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(untilDate.getTime())) {
        setError("Podaj poprawne daty dla trybu STRICT.");
        return;
      }
      if (fromDate.getTime() < Date.now() - 60_000) {
        setError("Data początkowa w trybie STRICT nie może być z przeszłości.");
        return;
      }
      if (untilDate.getTime() <= fromDate.getTime()) {
        setError("Data końcowa musi być późniejsza niż data początkowa.");
        return;
      }
      fromIso = fromDate.toISOString();
      untilIso = untilDate.toISOString();
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      pillar,
      availability_mode: availabilityMode,
      available_from: fromIso,
      available_until: untilIso,
      location: {
        lat: user.location?.lat ?? 50.2945,
        lng: user.location?.lng ?? 18.6714,
        label: locationLabel.trim() || user.location?.label || "Gliwice",
      },
      items: [
        ...offeringItems.map((item) => ({
          catalog_item_id: item.catalog_item_id,
          direction: "OFFERING",
          quantity: item.quantity,
          weight: item.weight,
        })),
        ...wantingItems.map((item) => ({
          catalog_item_id: item.catalog_item_id,
          direction: "WANTING",
          quantity: item.quantity,
          weight: item.weight,
        })),
      ],
    };

    setSubmitting(true);
    try {
      const created = await listingsApi.createListing(payload);
      setSuccessMsg(`Ogłoszenie „${created.title}” zostało opublikowane!`);
      setTitle("");
      setDescription("");
      setOfferingItems([]);
      setWantingItems([]);
      setAvailabilityMode("FLEXIBLE");
      if (onListingCreated) {
        await onListingCreated(created);
      }
    } catch (err) {
      setError(err.message || "Nie udało się utworzyć ogłoszenia.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel-card">
      <div className="panel-card-header">
        <div>
          <h2>Dodaj nowe ogłoszenie</h2>
          <p className="app-subtitle">
            Wybierz zasoby z wystandaryzowanego katalogu (<code>catalog_items</code>) oraz określ
            tryb dostępności czasowej.
          </p>
        </div>
      </div>

      {error && <div className="alert-box alert-error">{error}</div>}
      {successMsg && <div className="alert-box alert-success">{successMsg}</div>}

      {loadingCatalog ? (
        <div>Ładowanie katalogu zasobów...</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="listing-title">
              Tytuł ogłoszenia *
            </label>
            <input
              id="listing-title"
              type="text"
              className="field-input"
              placeholder="np. 10 kg świeżych malin prosto z pola"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="listing-desc">
              Opis szczegółowy
            </label>
            <textarea
              id="listing-desc"
              className="field-textarea"
              placeholder="Opisz stan przedmiotu, miejsce odbioru lub szczegóły usługi..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="auth-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="listing-pillar">
                Kategoria widoku (filar)
              </label>
              <select
                id="listing-pillar"
                className="field-select"
                value={pillar}
                onChange={(e) => setPillar(e.target.value)}
              >
                <option value="przedmioty">Przedmioty i plony</option>
                <option value="uslugi">Usługi</option>
                <option value="spolecznosc">Społeczność</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="listing-location">
                Lokalizacja odbioru / wykonania
              </label>
              <input
                id="listing-location"
                type="text"
                className="field-input"
                placeholder="np. Gliwice"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
              />
            </div>
          </div>

          {/* Wybór zasobów OFFERING / WANTING */}
          <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginBottom: "18px" }}>
            <CatalogItemSelector
              title="Co oferujesz (OFFERING) *"
              variant="offering"
              catalogItems={catalogItems}
              selectedItems={offeringItems}
              onChange={setOfferingItems}
            />

            <CatalogItemSelector
              title="Czego oczekujesz w zamian (WANTING) *"
              variant="wanting"
              catalogItems={catalogItems}
              selectedItems={wantingItems}
              onChange={setWantingItems}
            />
          </div>

          {/* Przełącznik trybu czasowego STRICT vs FLEXIBLE */}
          <div className="field-group">
            <span className="field-label">Elastyczność czasowa (availability_mode)</span>
            <div className="mode-toggle-grid">
              <button
                type="button"
                className={`mode-option ${availabilityMode === "FLEXIBLE" ? "active-flexible" : ""}`}
                onClick={() => setAvailabilityMode("FLEXIBLE")}
              >
                <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                  🕒 FLEXIBLE (Elastyczny termin)
                </div>
                <div style={{ fontSize: "13px", color: "#475569" }}>
                  Wymiana bez presji terminu („dogadamy się w ciągu tygodnia”). Algorytm nie odrzuca
                  kandydatów z innym grafikiem.
                </div>
              </button>

              <button
                type="button"
                className={`mode-option ${availabilityMode === "STRICT" ? "active-strict" : ""}`}
                onClick={() => {
                  setStrictCheckNow(Date.now());
                  setAvailabilityMode("STRICT");
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                  ⏰ STRICT (Konkretne okno czasowe)
                </div>
                <div style={{ fontSize: "13px", color: "#475569" }}>
                  Sztywne okno odbioru lub wykonania (idealne dla świeżych plonów i pilnych prac).
                </div>
              </button>
            </div>

            {availabilityMode === "STRICT" && (
              <div className="strict-window-box">
                <div className="auth-grid-2">
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label" htmlFor="strict-from">
                      Okno od (available_from) *
                    </label>
                    <input
                      id="strict-from"
                      type="datetime-local"
                      className="field-input"
                      value={availableFrom}
                      onChange={(e) => {
                        setStrictCheckNow(Date.now());
                        setAvailableFrom(e.target.value);
                      }}
                      required
                    />
                  </div>

                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label" htmlFor="strict-until">
                      Okno do (available_until) *
                    </label>
                    <input
                      id="strict-until"
                      type="datetime-local"
                      className="field-input"
                      value={availableUntil}
                      onChange={(e) => {
                        setStrictCheckNow(Date.now());
                        setAvailableUntil(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>

                {(() => {
                  const fromDate = availableFrom ? new Date(availableFrom) : null;
                  const untilDate = availableUntil ? new Date(availableUntil) : null;
                  if (!fromDate || !untilDate || Number.isNaN(fromDate.getTime()) || Number.isNaN(untilDate.getTime())) {
                    return (
                      <div className="field-hint-row" style={{ marginTop: "8px" }}>
                        <span className="hint-pill hint-warn">
                          Podaj obie daty dla okna czasowego STRICT
                        </span>
                      </div>
                    );
                  }
                  if (fromDate.getTime() < strictCheckNow - 60_000) {
                    return (
                      <div className="field-hint-row" style={{ marginTop: "8px" }}>
                        <span className="hint-pill hint-error">
                          ✕ Data początkowa nie może być z przeszłości
                        </span>
                      </div>
                    );
                  }
                  if (untilDate.getTime() <= fromDate.getTime()) {
                    return (
                      <div className="field-hint-row" style={{ marginTop: "8px" }}>
                        <span className="hint-pill hint-error">
                          ✕ Data końcowa musi być późniejsza niż data początkowa
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div className="field-hint-row" style={{ marginTop: "8px" }}>
                      <span className="hint-pill hint-ok">✓ Okno czasowe STRICT poprawne</span>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Publikowanie..." : "Opublikuj ogłoszenie"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
