import { useEffect, useState } from "react";
import { authApi, catalogApi } from "../services/api";
import { IS_MOCK_MODE } from "../services/apiClient";

const LEVEL_LABELS = {
  1: "Podstawowy",
  2: "Początkujący",
  3: "Średni",
  4: "Zaawansowany",
  5: "Ekspert",
};

export default function AuthPanel({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [locationLabel, setLocationLabel] = useState("Gliwice");
  const [lat, setLat] = useState("50.2945");
  const [lng, setLng] = useState("18.6714");
  const [isFarmer, setIsFarmer] = useState(false);

  const [skillCatalog, setSkillCatalog] = useState([]);
  const [initialSkills, setInitialSkills] = useState([]);
  const [selectedSkillId, setSelectedSkillId] = useState("");
  const [selectedLevel, setSelectedLevel] = useState(3);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [geoStatus, setGeoStatus] = useState("");

  useEffect(() => {
    let active = true;
    catalogApi
      .listItems({ type: "SKILL" })
      .then((items) => {
        if (!active) return;
        const list = Array.isArray(items) ? items : [];
        setSkillCatalog(list);
        if (list.length > 0) {
          setSelectedSkillId(String(list[0].id));
        }
      })
      .catch(() => {
        // Optional initial skills catalog can fail silently on login screen
      });
    return () => {
      active = false;
    };
  }, []);

  function fillDemoCredentials() {
    setMode("login");
    setEmail("marek@barter.local");
    setPassword("demo1234");
    setError("");
  }

  function handleUseGeolocation() {
    if (!navigator.geolocation) {
      setGeoStatus("Przeglądarka nie obsługuje geolokalizacji.");
      return;
    }
    setGeoStatus("Pobieranie pozycji...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(4));
        setLng(pos.coords.longitude.toFixed(4));
        setGeoStatus("Pobrano współrzędne GPS.");
      },
      () => {
        setGeoStatus("Nie udało się pobrać lokalizacji (brak zgody lub sygnału).");
      },
    );
  }

  function handleAddInitialSkill() {
    const id = Number(selectedSkillId);
    if (!id) return;
    if (initialSkills.some((s) => s.catalog_item_id === id)) return;
    const item = skillCatalog.find((c) => c.id === id);
    setInitialSkills((prev) => [
      ...prev,
      {
        catalog_item_id: id,
        name: item?.name || `Umiejętność #${id}`,
        proficiency_level: selectedLevel,
        is_active: true,
      },
    ]);
  }

  function handleRemoveInitialSkill(id) {
    setInitialSkills((prev) => prev.filter((s) => s.catalog_item_id !== id));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Podaj adres e-mail i hasło.");
      return;
    }

    if (mode === "register") {
      if (password.length < 6) {
        setError("Hasło powinno mieć co najmniej 6 znaków.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Hasła muszą być identyczne.");
        return;
      }
      if (!locationLabel.trim()) {
        setError("Podaj swoją miejscowość / okolicę (potrzebną do dopasowań lokalnych).");
        return;
      }
    }

    setSubmitting(true);
    try {
      let userData;
      if (mode === "login") {
        userData = await authApi.login({
          email: email.trim(),
          password,
        });
      } else {
        userData = await authApi.register({
          name: name.trim() || email.trim().split("@")[0],
          email: email.trim(),
          password,
          location: {
            lat: Number(lat) || 50.2945,
            lng: Number(lng) || 18.6714,
            label: locationLabel.trim(),
          },
          is_verified_farmer: isFarmer,
          skills: initialSkills.map((s) => ({
            catalog_item_id: s.catalog_item_id,
            proficiency_level: s.proficiency_level,
            is_active: true,
          })),
        });
      }
      onAuthSuccess(userData);
    } catch (err) {
      setError(err.message || "Nie udało się uwierzytelnić.");
    } finally {
      setSubmitting(false);
    }
  }

  const availableInitialSkills = skillCatalog.filter(
    (item) => !initialSkills.some((added) => added.catalog_item_id === item.id),
  );

  return (
    <section className="panel-card">
      <div className="panel-card-header">
        <div>
          <h2>{mode === "login" ? "Zaloguj się do konta" : "Załóż konto"}</h2>
          <p className="app-subtitle">
            {mode === "login"
              ? "Zaloguj się, aby zarządzać umiejętnościami i wysyłać propozycje wymiany."
              : "Utwórz profil i opcjonalnie dodaj wbudowane umiejętności już na starcie."}
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className={`nav-tab ${mode === "login" ? "active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Logowanie
          </button>
          <button
            type="button"
            className={`nav-tab ${mode === "register" ? "active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Rejestracja
          </button>
        </div>
      </div>

      {error && <div className="alert-box alert-error">{error}</div>}

      <form onSubmit={handleSubmit}>
        {mode === "register" && (
          <div className="field-group">
            <label className="field-label" htmlFor="auth-name">
              Imię lub nazwa profilu
            </label>
            <input
              id="auth-name"
              type="text"
              className="field-input"
              placeholder="np. Marek Kowalski"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        )}

        <div className="grid-2">
          <div className="field-group">
            <label className="field-label" htmlFor="auth-email">
              Adres e-mail *
            </label>
            <input
              id="auth-email"
              type="email"
              className="field-input"
              placeholder="marek@barter.local"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="auth-password">
              Hasło *
            </label>
            <input
              id="auth-password"
              type="password"
              className="field-input"
              placeholder="Minimum 6 znaków"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        </div>

        {mode === "register" && (
          <>
            <div className="grid-2">
              <div className="field-group">
                <label className="field-label" htmlFor="auth-confirm">
                  Powtórz hasło *
                </label>
                <input
                  id="auth-confirm"
                  type="password"
                  className="field-input"
                  placeholder="Powtórz hasło"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="auth-location">
                  Miejscowość / okolica *
                </label>
                <input
                  id="auth-location"
                  type="text"
                  className="field-input"
                  placeholder="np. Gliwice"
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid-2" style={{ alignItems: "end", marginBottom: "14px" }}>
              <div style={{ display: "flex", gap: "8px" }}>
                <div className="field-group" style={{ flex: 1, marginBottom: 0 }}>
                  <label className="field-label" htmlFor="auth-lat">
                    Szerokość (lat)
                  </label>
                  <input
                    id="auth-lat"
                    type="text"
                    className="field-input"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                  />
                </div>
                <div className="field-group" style={{ flex: 1, marginBottom: 0 }}>
                  <label className="field-label" htmlFor="auth-lng">
                    Długość (lng)
                  </label>
                  <input
                    id="auth-lng"
                    type="text"
                    className="field-input"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleUseGeolocation}
                >
                  📍 Użyj mojej lokalizacji
                </button>
                {geoStatus && (
                  <div style={{ fontSize: "12px", color: "#475569", marginTop: "4px" }}>
                    {geoStatus}
                  </div>
                )}
              </div>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "14px",
                fontWeight: 600,
                color: "#166534",
                marginBottom: "16px",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isFarmer}
                onChange={(e) => setIsFarmer(e.target.checked)}
                style={{ width: "16px", height: "16px" }}
              />
              🌾 Jestem lokalnym rolnikiem / wytwórcą
            </label>

            {/* Opcjonalny krok dodania wbudowanych umiejętności przy rejestracji */}
            <div className="selector-box offering" style={{ marginBottom: "16px" }}>
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#166534",
                  marginBottom: "8px",
                }}
              >
                OPCJONALNIE: DODAJ WBUDOWANE UMIEJĘTNOŚCI NA START
              </div>

              {availableInitialSkills.length > 0 && (
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <select
                    className="field-select"
                    style={{ flex: "1 1 220px" }}
                    value={selectedSkillId}
                    onChange={(e) => setSelectedSkillId(e.target.value)}
                  >
                    {availableInitialSkills.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>

                  <select
                    className="field-select"
                    style={{ width: "165px" }}
                    value={selectedLevel}
                    onChange={(e) => setSelectedLevel(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <option key={lvl} value={lvl}>
                        Poziom {lvl} — {LEVEL_LABELS[lvl]}
                      </option>
                    ))}
                  </select>

                  <button type="button" className="btn btn-success btn-sm" onClick={handleAddInitialSkill}>
                    + Dodaj
                  </button>
                </div>
              )}

              {initialSkills.length > 0 && (
                <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "6px" }}>
                  {initialSkills.map((skill) => (
                    <div key={skill.catalog_item_id} className="selector-item-row">
                      <span>
                        <strong>{skill.name}</strong> — poziom {skill.proficiency_level}/5 (
                        {LEVEL_LABELS[skill.proficiency_level]})
                      </span>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleRemoveInitialSkill(skill.catalog_item_id)}
                      >
                        Usuń
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting
              ? "Przetwarzanie..."
              : mode === "login"
                ? "Zaloguj się"
                : "Utwórz konto"}
          </button>

          {IS_MOCK_MODE && mode === "login" && (
            <button type="button" className="btn" onClick={fillDemoCredentials}>
              Wypełnij dane demo
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
