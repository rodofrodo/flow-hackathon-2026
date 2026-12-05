import { useEffect, useState } from "react";
import { authApi } from "../services/api";

const FARMER_CATEGORIES = [
  "Owoce sezonowe",
  "Warzywa",
  "Miód i produkty pszczele",
  "Jaja i nabiał",
  "Przetwory domowe",
  "Pieczywo i wypieki",
  "Zioła i sadzonki",
  "Rękodzieło",
];

const DELIVERY_MODES = [
  "Odbiór w gospodarstwie",
  "Dowóz lokalny",
  "Targ lub punkt odbioru",
];

const RADIUS_OPTIONS = [5, 15, 30, 50];

export default function FarmerVerificationModal({ user, onClose, onSaved }) {
  const existingProfile = user?.farmer_profile || null;

  const [farmName, setFarmName] = useState(existingProfile?.farm_name || "");
  const [categories, setCategories] = useState(
    Array.isArray(existingProfile?.categories) ? existingProfile.categories : [],
  );
  const [deliveryModes, setDeliveryModes] = useState(
    Array.isArray(existingProfile?.delivery_modes) ? existingProfile.delivery_modes : [],
  );
  const [radiusKm, setRadiusKm] = useState(Number(existingProfile?.radius_km) || 15);
  const [description, setDescription] = useState(existingProfile?.description || "");
  const [acceptedRules, setAcceptedRules] = useState(Boolean(user?.is_verified_farmer));

  const [touchedName, setTouchedName] = useState(false);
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

  const cleanFarmName = farmName.trim();
  const farmNameValid = cleanFarmName.length >= 3;
  const categoriesValid = categories.length >= 1;
  const deliveryValid = deliveryModes.length >= 1;

  const readyCount =
    (farmNameValid ? 1 : 0) +
    (categoriesValid ? 1 : 0) +
    (deliveryValid ? 1 : 0) +
    (acceptedRules ? 1 : 0);

  const trimmedDescLen = description.trim().length;
  const descPercent = Math.min(100, Math.round((trimmedDescLen / 280) * 100));

  function toggleCategory(category) {
    setCategories((prev) =>
      prev.includes(category) ? prev.filter((item) => item !== category) : [...prev, category],
    );
  }

  function toggleDeliveryMode(mode) {
    setDeliveryModes((prev) =>
      prev.includes(mode) ? prev.filter((item) => item !== mode) : [...prev, mode],
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setTouchedName(true);

    if (!farmNameValid) {
      setError("Podaj nazwę gospodarstwa lub pracowni (minimum 3 znaki).");
      return;
    }
    if (!categoriesValid) {
      setError("Wybierz co najmniej jedną kategorię lokalnych wyrobów.");
      return;
    }
    if (!deliveryValid) {
      setError("Wybierz co najmniej jedną formę odbioru lub dostawy.");
      return;
    }
    if (!acceptedRules) {
      setError("Potwierdź zasady krótkiego łańcucha dostaw, aby aktywować status.");
      return;
    }

    setSaving(true);
    try {
      const updatedUser = await authApi.updateProfile({
        is_verified_farmer: true,
        farmer_profile: {
          farm_name: cleanFarmName,
          categories,
          delivery_modes: deliveryModes,
          radius_km: Number(radiusKm) || 15,
          description: description.trim(),
        },
      });
      if (onSaved) {
        await onSaved(updatedUser);
      }
    } catch (err) {
      setError(err.message || "Nie udało się zapisać weryfikacji gospodarstwa.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Weryfikacja lokalnego rolnika lub wytwórcy"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content">
        <div className="panel-card-header">
          <div style={{ minWidth: 0, flex: "1 1 240px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
              <h3 style={{ fontSize: "20px", margin: 0 }}>
                🌾 {user?.is_verified_farmer ? "Edycja danych gospodarstwa" : "Weryfikacja lokalnego wytwórcy"}
              </h3>
              <span className={`pill-badge ${readyCount === 4 ? "pill-green" : "pill-gray"}`}>
                Gotowe: {readyCount}/4
              </span>
            </div>
            <p className="app-subtitle">
              Aktywuj odznakę lokalnego rolnika, aby Twoje ogłoszenia wyróżniały się na tablicy.
            </p>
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

        <form onSubmit={handleSubmit}>
          {error && <div className="alert-box alert-error">{error}</div>}

          <div className="field-group">
            <label className="field-label" htmlFor="farmer-farm-name">
              Nazwa gospodarstwa lub pracowni
            </label>
            <input
              id="farmer-farm-name"
              type="text"
              className={`auth-input ${
                cleanFarmName.length === 0
                  ? ""
                  : farmNameValid
                    ? "is-valid"
                    : touchedName
                      ? "is-invalid"
                      : ""
              }`}
              maxLength={80}
              placeholder="np. Sad u Kowalskich lub Pasieka Dolina"
              value={farmName}
              onBlur={() => setTouchedName(true)}
              onChange={(e) => setFarmName(e.target.value)}
            />
            <div className="field-hint-row">
              {farmNameValid ? (
                <span className="hint-pill hint-ok">✓ Czytelna nazwa gospodarstwa</span>
              ) : touchedName && cleanFarmName.length > 0 ? (
                <span className="hint-pill hint-warn">
                  Jeszcze {3 - cleanFarmName.length} zn. (min. 3)
                </span>
              ) : (
                <span className="hint-pill hint-neutral">
                  Widoczna dla sąsiadów przy weryfikacji
                </span>
              )}
            </div>
          </div>

          <div className="field-group">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <span className="field-label" style={{ marginBottom: 0 }}>
                Kategorie lokalnych wyrobów
              </span>
              <span className={`hint-pill ${categoriesValid ? "hint-ok" : "hint-neutral"}`}>
                {categoriesValid ? `Wybrano: ${categories.length}` : "Wybierz min. 1"}
              </span>
            </div>
            <div className="farmer-chip-grid">
              {FARMER_CATEGORIES.map((category) => {
                const selected = categories.includes(category);
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={selected}
                    className={`farmer-chip ${selected ? "active" : ""}`}
                    onClick={() => toggleCategory(category)}
                  >
                    {selected ? "✓ " : "+ "}
                    {category}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-group">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <span className="field-label" style={{ marginBottom: 0 }}>
                Preferowana forma odbioru i sprzedaży
              </span>
              <span className={`hint-pill ${deliveryValid ? "hint-ok" : "hint-neutral"}`}>
                {deliveryValid ? `Wybrano: ${deliveryModes.length}` : "Wybierz min. 1"}
              </span>
            </div>
            <div className="farmer-chip-grid">
              {DELIVERY_MODES.map((mode) => {
                const selected = deliveryModes.includes(mode);
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={selected}
                    className={`farmer-chip ${selected ? "active" : ""}`}
                    onClick={() => toggleDeliveryMode(mode)}
                  >
                    {selected ? "✓ " : "+ "}
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-group">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <span className="field-label" style={{ marginBottom: 0 }}>
                Zasięg lokalnego działania
              </span>
              <span className="hint-pill hint-neutral">Promień od {user?.location?.label || "Twojej okolicy"}</span>
            </div>
            <div className="weight-pills" role="group" aria-label="Zasięg lokalnego działania">
              {RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
                  className={`weight-pill ${Number(radiusKm) === km ? "active" : ""}`}
                  onClick={() => setRadiusKm(km)}
                >
                  do {km} km
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="field-label" htmlFor="farmer-desc">
                Krótki opis gospodarstwa lub produkcji (opcjonalnie)
              </label>
              <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
                {description.length} / 280
              </span>
            </div>
            <textarea
              id="farmer-desc"
              className="field-textarea"
              maxLength={280}
              placeholder="Opisz krótko uprawy, sposób produkcji lub godziny odbioru..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <div className="bio-meter-track" aria-hidden="true">
              <div
                className={`bio-meter-fill ${trimmedDescLen >= 30 ? "good" : ""}`}
                style={{ width: `${descPercent}%` }}
              />
            </div>
          </div>

          <div className="field-group">
            <label className={`farmer-checkbox-card ${acceptedRules ? "checked" : ""}`}>
              <input
                type="checkbox"
                checked={acceptedRules}
                onChange={(e) => setAcceptedRules(e.target.checked)}
              />
              <span>
                Potwierdzam, że oferowane wyroby pochodzą z mojego lokalnego gospodarstwa lub
                pracowni i są przekazywane bezpośrednio bez pośredników.
              </span>
            </label>
          </div>

          <div className="modal-footer-bar">
            <span className="hint-pill hint-neutral">
              {readyCount === 4
                ? "✓ Wszystkie wymagane pola gotowe"
                : `Uzupełnij jeszcze ${4 - readyCount} z 4 kroków`}
            </span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="btn" disabled={saving} onClick={onClose}>
                Anuluj
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving
                  ? "Zapisywanie..."
                  : user?.is_verified_farmer
                    ? "Zapisz zmiany gospodarstwa"
                    : "Aktywuj status rolnika"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
