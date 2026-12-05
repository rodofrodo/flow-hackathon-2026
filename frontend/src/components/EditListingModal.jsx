import { useEffect, useState } from "react";
import { catalogApi, listingsApi } from "../services/api";
import CatalogItemSelector from "./CatalogItemSelector";

const PILLAR_OPTIONS = [
  { id: "przedmioty", label: "📦 Przedmioty i plony" },
  { id: "uslugi", label: "🛠️ Usługi" },
  { id: "spolecznosc", label: "🤝 Społeczność" },
];

const STATUS_OPTIONS = [
  { id: "ACTIVE", label: "Aktywne" },
  { id: "PAUSED", label: "Wstrzymane" },
  { id: "CLOSED", label: "Zakończone" },
];

const QUICK_CITIES = ["Gliwice", "Zabrze", "Katowice", "Bytom", "Rybnik", "Pyskowice"];

function toLocalDateTimeInput(isoString, fallbackOffsetHours = 2) {
  const date = isoString ? new Date(isoString) : new Date(Date.now() + fallbackOffsetHours * 3600_000);
  if (Number.isNaN(date.getTime())) {
    const fallback = new Date(Date.now() + fallbackOffsetHours * 3600_000);
    const offsetMs = fallback.getTimezoneOffset() * 60_000;
    return new Date(fallback.getTime() - offsetMs).toISOString().slice(0, 16);
  }
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function mapListingItemsToSelector(items) {
  return (Array.isArray(items) ? items : []).map((item) => {
    let parsedQty = Number(item.quantity_value);
    let parsedUnit = item.unit || "";

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      const match = String(item.quantity || "").trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
      if (match) {
        parsedQty = Math.max(1, Math.round(Number(match[1].replace(",", ".")) || 1));
        if (!parsedUnit && match[2]) {
          parsedUnit = match[2].trim();
        }
      } else {
        parsedQty = 1;
      }
    }

    return {
      catalog_item_id: Number(item.id ?? item.catalog_item_id),
      name: item.name,
      type: item.type || "PRODUCT",
      unit: parsedUnit || "szt.",
      quantity: parsedQty,
      weight: Number(item.weight) || 1.0,
    };
  });
}

export default function EditListingModal({ listing, onClose, onSaved }) {
  const [catalogItems, setCatalogItems] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [title, setTitle] = useState(listing.title || "");
  const [titleTouched, setTitleTouched] = useState(false);
  const [description, setDescription] = useState(listing.description || "");
  const [pillar, setPillar] = useState(listing.pillar || "przedmioty");
  const [status, setStatus] = useState(listing.status || "ACTIVE");
  const [locationLabel, setLocationLabel] = useState(listing.location?.label || "Gliwice");

  const [offeringItems, setOfferingItems] = useState(() => mapListingItemsToSelector(listing.offering));
  const [wantingItems, setWantingItems] = useState(() => mapListingItemsToSelector(listing.wanting));

  const [availabilityMode, setAvailabilityMode] = useState(
    listing.availability_mode === "STRICT" ? "STRICT" : "FLEXIBLE",
  );
  const [availableFrom, setAvailableFrom] = useState(() =>
    toLocalDateTimeInput(listing.available_from_iso, 2),
  );
  const [availableUntil, setAvailableUntil] = useState(() =>
    toLocalDateTimeInput(listing.available_until_iso, 5),
  );
  const [strictCheckNow, setStrictCheckNow] = useState(() => Date.now());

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

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setTitleTouched(true);

    if (!titleValid) {
      setError("Podaj czytelny tytuł ogłoszenia (minimum 4 znaki).");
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
      status,
      availability_mode: availabilityMode,
      available_from: fromIso,
      available_until: untilIso,
      location: {
        lat: listing.location?.lat ?? 50.2945,
        lng: listing.location?.lng ?? 18.6714,
        label: locationLabel.trim() || "Gliwice",
      },
      items: [
        ...offeringItems.map((item) => ({
          catalog_item_id: item.catalog_item_id,
          direction: "OFFERING",
          quantity: item.quantity,
          unit: item.unit,
          weight: item.weight,
        })),
        ...wantingItems.map((item) => ({
          catalog_item_id: item.catalog_item_id,
          direction: "WANTING",
          quantity: item.quantity,
          unit: item.unit,
          weight: item.weight,
        })),
      ],
    };

    setSaving(true);
    try {
      const updated = await listingsApi.updateListing(listing.id, payload);
      await onSaved(updated);
    } catch (err) {
      setError(err.message || "Nie udało się zapisać zmian ogłoszenia.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Edytuj ogłoszenie"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content modal-wide">
        <div className="panel-card-header">
          <div style={{ minWidth: 0, flex: "1 1 240px" }}>
            <h3 style={{ fontSize: "20px", marginBottom: "4px" }}>Edytuj ogłoszenie</h3>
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

        {error && <div className="alert-box alert-error">{error}</div>}

        {loadingCatalog ? (
          <div className="alert-box alert-info">Ładowanie słownika zasobów...</div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="field-group">
              <label className="field-label" htmlFor="edit-listing-title">
                Tytuł ogłoszenia *
              </label>
              <input
                id="edit-listing-title"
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
                value={title}
                onBlur={() => setTitleTouched(true)}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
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

            <div className="auth-grid-2">
              <div className="field-group">
                <span className="field-label">Status ogłoszenia</span>
                <div className="weight-pills" role="radiogroup" aria-label="Status ogłoszenia">
                  {STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={status === opt.id}
                      className={`weight-pill ${status === opt.id ? "active" : ""}`}
                      onClick={() => setStatus(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="edit-listing-location">
                  Lokalizacja
                </label>
                <input
                  id="edit-listing-location"
                  type="text"
                  className={`auth-input ${locationLabel.trim() ? "is-valid" : ""}`}
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                />
                <div className="quick-city-row">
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
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label className="field-label" htmlFor="edit-listing-desc">
                  Opis szczegółowy
                </label>
                <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
                  {description.length} / 400
                </span>
              </div>
              <textarea
                id="edit-listing-desc"
                className="field-textarea"
                maxLength={400}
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

            <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginBottom: "16px" }}>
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

            <div className="field-group">
              <span className="field-label">Tryb dostępności wymiany</span>
              <div className="auth-grid-2">
                <button
                  type="button"
                  className={`listing-mode-card ${
                    availabilityMode === "FLEXIBLE" ? "active-flexible" : ""
                  }`}
                  onClick={() => setAvailabilityMode("FLEXIBLE")}
                >
                  <div style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a", marginBottom: "4px" }}>
                    🕒 Elastyczny termin
                  </div>
                  <div style={{ fontSize: "12px", color: "#475569", lineHeight: 1.45 }}>
                    Szczegóły i godzinę ustalisz bezpośrednio po zgłoszeniu.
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
                  <div style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a", marginBottom: "4px" }}>
                    ⏰ Konkretne okno czasowe
                  </div>
                  <div style={{ fontSize: "12px", color: "#475569", lineHeight: 1.45 }}>
                    Wymiana dostępna wyłącznie w określonych godzinach odbioru.
                  </div>
                </button>
              </div>
            </div>

            <div className={`collapse-reveal ${availabilityMode === "STRICT" ? "open" : ""}`}>
              <div className="collapse-reveal-inner">
                <div className="strict-window-box" style={{ marginBottom: "14px" }}>
                  <div className="auth-grid-2">
                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="edit-strict-from">
                        Początek okna *
                      </label>
                      <input
                        id="edit-strict-from"
                        type="datetime-local"
                        className={`auth-input ${strictValid ? "is-valid" : "is-invalid"}`}
                        value={availableFrom}
                        onChange={(e) => {
                          setStrictCheckNow(Date.now());
                          setAvailableFrom(e.target.value);
                        }}
                        required={availabilityMode === "STRICT"}
                      />
                    </div>

                    <div className="field-group" style={{ marginBottom: 0 }}>
                      <label className="field-label" htmlFor="edit-strict-until">
                        Koniec okna *
                      </label>
                      <input
                        id="edit-strict-until"
                        type="datetime-local"
                        className={`auth-input ${strictValid ? "is-valid" : "is-invalid"}`}
                        value={availableUntil}
                        onChange={(e) => {
                          setStrictCheckNow(Date.now());
                          setAvailableUntil(e.target.value);
                        }}
                        required={availabilityMode === "STRICT"}
                      />
                    </div>
                  </div>
                  <div className="field-hint-row">
                    <span className={`hint-pill hint-${strictMessage.type}`}>
                      {strictMessage.text}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer-bar">
              <span className="hint-pill hint-neutral">Zmiany odświeżą tablicę ogłoszeń</span>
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
