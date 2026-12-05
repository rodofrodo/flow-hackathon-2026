import { useEffect, useState } from "react";
import { catalogApi, listingsApi } from "../services/api";
import { isMockActive } from "../services/apiClient";
import CatalogItemSelector from "./CatalogItemSelector";

const PILLAR_OPTIONS = [
  { id: "przedmioty", label: "📦 Przedmioty i plony" },
  { id: "uslugi", label: "🛠️ Usługi" },
  { id: "spolecznosc", label: "🤝 Społeczność" },
];

const QUICK_CITIES = ["Gliwice", "Zabrze", "Katowice", "Bytom", "Rybnik", "Pyskowice"];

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
  const [titleTouched, setTitleTouched] = useState(false);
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
        if (active) setError(err.message || "Nie udało się pobrać słownika zasobów.");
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
      <section className="profile-card">
        <div className="panel-card-header">
          <h2>Dodaj nowe ogłoszenie</h2>
        </div>
        <div className="alert-box alert-info">
          Aby wystawić ogłoszenie wymiany, musisz być zalogowany.
        </div>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Przejdź do logowania lub rejestracji
        </button>
      </section>
    );
  }

  function handleResetForm() {
    setTitle("");
    setTitleTouched(false);
    setDescription("");
    setPillar("przedmioty");
    setLocationLabel(user?.location?.label || "Gliwice");
    setOfferingItems([]);
    setWantingItems([]);
    setAvailabilityMode("FLEXIBLE");
    const range = getDefaultStrictRange();
    setAvailableFrom(range.from);
    setAvailableUntil(range.until);
    setError("");
    setSuccessMsg("");
  }

  function handleFillExample() {
    const raspberries = catalogItems.find((i) => i.id === 101) || catalogItems[0];
    const electrical = catalogItems.find((i) => i.id === 201) || catalogItems[1];
    const range = getDefaultStrictRange();

    setTitle("8 kg świeżych malin prosto z porannego zbioru");
    setTitleTouched(true);
    setDescription(
      "Odbiór bezpośrednio na miejscu. Szukam pomocy przy drobnych naprawach elektrycznych lub innych pracach.",
    );
    setPillar("przedmioty");
    setLocationLabel("Gliwice");
    if (raspberries) {
      setOfferingItems([
        {
          catalog_item_id: raspberries.id,
          name: raspberries.name,
          type: raspberries.type,
          unit: raspberries.defaultUnit || "kg",
          quantity: 8,
          weight: 1.0,
        },
      ]);
    }
    if (electrical) {
      setWantingItems([
        {
          catalog_item_id: electrical.id,
          name: electrical.name,
          type: electrical.type,
          unit: electrical.defaultUnit || "godz.",
          quantity: 2,
          weight: 1.5,
        },
      ]);
    }
    setStrictCheckNow(Date.now());
    setAvailabilityMode("STRICT");
    setAvailableFrom(range.from);
    setAvailableUntil(range.until);
    setError("");
    setSuccessMsg("");
  }

  // Ocena okna czasowego w trybie dokładnym
  let strictValid = true;
  let strictMessage = { type: "ok", text: "✓ Okno czasowe poprawne" };
  if (availabilityMode === "STRICT") {
    const fromDate = availableFrom ? new Date(availableFrom) : null;
    const untilDate = availableUntil ? new Date(availableUntil) : null;
    if (!fromDate || !untilDate || Number.isNaN(fromDate.getTime()) || Number.isNaN(untilDate.getTime())) {
      strictValid = false;
      strictMessage = { type: "warn", text: "Podaj początek oraz koniec okna czasowego" };
    } else if (fromDate.getTime() < strictCheckNow - 60_000) {
      strictValid = false;
      strictMessage = { type: "error", text: "✕ Początek okna nie może być z przeszłości" };
    } else if (untilDate.getTime() <= fromDate.getTime()) {
      strictValid = false;
      strictMessage = {
        type: "error",
        text: "✕ Koniec okna musi być późniejszy niż jego początek",
      };
    }
  }

  const cleanTitle = title.trim();
  const titleValid = cleanTitle.length >= 4;
  const descLen = description.trim().length;
  const descPercent = Math.min(100, Math.round((descLen / 160) * 100));

  const readinessCount =
    (titleValid ? 1 : 0) +
    (offeringItems.length > 0 ? 1 : 0) +
    (wantingItems.length > 0 ? 1 : 0) +
    (availabilityMode === "FLEXIBLE" || strictValid ? 1 : 0);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setTitleTouched(true);

    if (!cleanTitle) {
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
      if (!strictValid) {
        setError("Popraw daty w wybranym oknie czasowym.");
        return;
      }
      fromIso = new Date(availableFrom).toISOString();
      untilIso = new Date(availableUntil).toISOString();
    }

    const payload = {
      title: cleanTitle,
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
      setSuccessMsg(`Ogłoszenie „${created.title}” zostało opublikowane.`);
      handleResetForm();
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
    <section className="profile-card">
      <div className="panel-card-header">
        <div>
          <h2>Dodaj nowe ogłoszenie</h2>
          <p className="app-subtitle">
            Określ, co oferujesz, czego szukasz w zamian oraz kiedy możliwa jest wymiana.
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <span className={`pill-badge ${readinessCount === 4 ? "pill-green" : "pill-gray"}`}>
            Gotowe: {readinessCount} / 4
          </span>
          {isMockActive() && (
            <button type="button" className="btn btn-sm" onClick={handleFillExample}>
              Wypełnij przykład
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert-box alert-error">{error}</div>}
      {successMsg && <div className="alert-box alert-success">{successMsg}</div>}

      {loadingCatalog ? (
        <div className="alert-box alert-info">Ładowanie słownika zasobów...</div>
      ) : (
        <form onSubmit={handleSubmit}>
          {/* Sekcja 1: Podstawowe informacje */}
          <div>
            <h3 className="listing-section-title">1. Podstawowe informacje</h3>

            <div className="field-group">
              <label className="field-label" htmlFor="listing-title">
                Tytuł ogłoszenia *
              </label>
              <input
                id="listing-title"
                type="text"
                className={`auth-input ${
                  cleanTitle.length === 0
                    ? titleTouched
                      ? "is-invalid"
                      : ""
                    : titleValid
                      ? "is-valid"
                      : "is-invalid"
                }`}
                placeholder="np. 10 kg świeżych malin prosto z pola"
                value={title}
                onBlur={() => setTitleTouched(true)}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <div
                className={`collapse-reveal ${
                  cleanTitle.length > 0 || titleTouched ? "open" : ""
                }`}
              >
                <div className="collapse-reveal-inner">
                  <div className="field-hint-row">
                    {titleValid ? (
                      <span className="hint-pill hint-ok">✓ Czytelny tytuł ogłoszenia</span>
                    ) : (
                      <span className="hint-pill hint-warn">
                        Wpisz krótki, konkretny tytuł (min. 4 znaki)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="field-group">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label className="field-label" htmlFor="listing-desc">
                  Opis szczegółowy
                </label>
                <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
                  {description.length} / 400
                </span>
              </div>
              <textarea
                id="listing-desc"
                className="field-textarea"
                maxLength={400}
                placeholder="Opisz stan przedmiotu, miejsce odbioru lub szczegóły usługi..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <div className="bio-meter-track" aria-hidden="true">
                <div
                  className={`bio-meter-fill ${descLen >= 30 ? "good" : ""}`}
                  style={{ width: `${descPercent}%` }}
                />
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">Kategoria ogłoszenia</span>
              <div className="pillar-radio-grid" role="radiogroup" aria-label="Kategoria ogłoszenia">
                {PILLAR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={pillar === opt.id}
                    className={`pillar-radio-btn ${pillar === opt.id ? "active" : ""}`}
                    onClick={() => setPillar(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="listing-location">
                Lokalizacja odbioru lub wykonania
              </label>
              <input
                id="listing-location"
                type="text"
                className={`auth-input ${locationLabel.trim() ? "is-valid" : ""}`}
                placeholder="np. Gliwice"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
              />
              <div className="quick-city-row">
                <span style={{ fontSize: "11px", color: "#64748b" }}>Szybki wybór:</span>
                {QUICK_CITIES.map((city) => (
                  <button
                    key={city}
                    type="button"
                    className="quick-city-btn"
                    onClick={() => setLocationLabel(city)}
                  >
                    {city}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sekcja 2: Wybór zasobów */}
          <div className="listing-section">
            <h3 className="listing-section-title">2. Zasoby wymiany</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <CatalogItemSelector
                title="Co oferujesz *"
                variant="offering"
                catalogItems={catalogItems}
                selectedItems={offeringItems}
                onChange={setOfferingItems}
              />

              <CatalogItemSelector
                title="Czego oczekujesz w zamian *"
                variant="wanting"
                catalogItems={catalogItems}
                selectedItems={wantingItems}
                onChange={setWantingItems}
              />
            </div>
          </div>

          {/* Sekcja 3: Dostępność czasowa */}
          <div className="listing-section">
            <h3 className="listing-section-title">3. Dostępność czasowa</h3>

            <div className="mode-toggle-grid">
              <button
                type="button"
                className={`listing-mode-card ${
                  availabilityMode === "FLEXIBLE" ? "active-flexible" : ""
                }`}
                onClick={() => setAvailabilityMode("FLEXIBLE")}
              >
                <div style={{ fontWeight: 700, marginBottom: "4px", color: "#0f172a" }}>
                  🕒 Elastyczny termin
                </div>
                <div style={{ fontSize: "13px", color: "#475569", lineHeight: 1.45 }}>
                  Wymiana bez presji godziny — dogadacie się w dogodnym czasie.
                </div>
              </button>

              <button
                type="button"
                className={`listing-mode-card ${
                  availabilityMode === "STRICT" ? "active-strict" : ""
                }`}
                onClick={() => {
                  setStrictCheckNow(Date.now());
                  setAvailabilityMode("STRICT");
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: "4px", color: "#0f172a" }}>
                  ⏰ Konkretne okno czasowe
                </div>
                <div style={{ fontSize: "13px", color: "#475569", lineHeight: 1.45 }}>
                  Dokładny dzień i godziny odbioru lub wykonania — idealne dla świeżych plonów i
                  pilnych spraw.
                </div>
              </button>
            </div>

            <div className={`collapse-reveal ${availabilityMode === "STRICT" ? "open" : ""}`}>
              <div className="collapse-reveal-inner">
                <div className="strict-window-box">
                  <div className="auth-grid-2">
                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="strict-from">
                        Początek okna *
                      </label>
                      <input
                        id="strict-from"
                        type="datetime-local"
                        className="auth-input"
                        value={availableFrom}
                        onChange={(e) => {
                          setStrictCheckNow(Date.now());
                          setAvailableFrom(e.target.value);
                        }}
                        required={availabilityMode === "STRICT"}
                      />
                    </div>

                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="strict-until">
                        Koniec okna *
                      </label>
                      <input
                        id="strict-until"
                        type="datetime-local"
                        className="auth-input"
                        value={availableUntil}
                        onChange={(e) => {
                          setStrictCheckNow(Date.now());
                          setAvailableUntil(e.target.value);
                        }}
                        required={availabilityMode === "STRICT"}
                      />
                    </div>
                  </div>

                  <div className="field-hint-row" style={{ marginTop: "8px" }}>
                    <span className={`hint-pill hint-${strictMessage.type}`}>
                      {strictMessage.text}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Pasek podsumowania i wysyłki */}
          <div className="listing-submit-bar">
            <span style={{ fontSize: "13px", color: "#475569" }}>
              Oferujesz: <strong>{offeringItems.length}</strong> • Oczekujesz:{" "}
              <strong>{wantingItems.length}</strong> • Termin:{" "}
              <strong>
                {availabilityMode === "STRICT" ? "Konkretne okno" : "Elastyczny"}
              </strong>
            </span>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn"
                disabled={submitting}
                onClick={handleResetForm}
              >
                Wyczyść
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "Publikowanie..." : "Opublikuj ogłoszenie"}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
