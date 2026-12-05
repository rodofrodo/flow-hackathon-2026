import { useEffect, useState } from "react";
import { authApi, catalogApi } from "../services/api";
import { isMockActive } from "../services/apiClient";

const LEVEL_LABELS = {
  1: "Podstawowy",
  2: "Początkujący",
  3: "Średni",
  4: "Zaawansowany",
  5: "Ekspert",
};

async function resolveCityLabel(lat, lng) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10`,
      { signal: controller.signal },
    );
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    const addr = data?.address || {};
    return addr.city || addr.town || addr.village || addr.municipality || "";
  } catch {
    return "";
  }
}

export default function AuthPanel({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");

  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [locationLabel, setLocationLabel] = useState("");
  const [coords, setCoords] = useState(null);
  const [usingGps, setUsingGps] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoHint, setGeoHint] = useState({ type: "", text: "" });

  const [isFarmer, setIsFarmer] = useState(false);
  const [showSkillsStep, setShowSkillsStep] = useState(false);
  const [skillCatalog, setSkillCatalog] = useState([]);
  const [initialSkills, setInitialSkills] = useState([]);
  const [selectedSkillId, setSelectedSkillId] = useState("");
  const [selectedLevel, setSelectedLevel] = useState(3);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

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
        // Optional initial skills catalog on registration screen
      });
    return () => {
      active = false;
    };
  }, []);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
  }

  function handleUseDemoAccount() {
    setMode("login");
    setLoginIdentifier("marek@barter.local");
    setPassword("demo1234");
    setError("");
  }

  function handleLocationInputChange(value) {
    setLocationLabel(value);
    if (usingGps) {
      setUsingGps(false);
      setCoords(null);
      setGeoHint({ type: "", text: "" });
    }
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setGeoHint({
        type: "error",
        text: "Twoja przeglądarka nie obsługuje geolokalizacji — wpisz miejscowość ręcznie.",
      });
      return;
    }

    setGeoLoading(true);
    setGeoHint({ type: "", text: "Pobieranie bieżącej lokalizacji..." });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextCoords = {
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        };
        const city = await resolveCityLabel(nextCoords.lat, nextCoords.lng);
        setCoords(nextCoords);
        setUsingGps(true);
        setLocationLabel(city || "Moja bieżąca lokalizacja (GPS)");
        setGeoHint({
          type: "success",
          text: city
            ? `Wykryto lokalizację: ${city} (GPS aktywny).`
            : "Pobrano Twoją bieżącą lokalizację z przeglądarki.",
        });
        setGeoLoading(false);
      },
      () => {
        setUsingGps(false);
        setGeoLoading(false);
        setGeoHint({
          type: "error",
          text: "Nie udało się pobrać lokalizacji (brak zgody lub sygnału). Wpisz miejscowość ręcznie.",
        });
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  function handleAddInitialSkill() {
    const id = Number(selectedSkillId);
    if (!id || initialSkills.some((s) => s.catalog_item_id === id)) return;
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

    if (mode === "login") {
      const identifier = loginIdentifier.trim();
      if (!identifier || !password) {
        setError("Podaj e-mail lub nazwę użytkownika oraz hasło.");
        return;
      }

      setSubmitting(true);
      try {
        const userData = await authApi.login({
          email: identifier,
          username: identifier,
          password,
        });
        onAuthSuccess(userData);
      } catch (err) {
        setError(err.message || "Nie udało się zalogować.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const cleanName = fullName.trim();
    const cleanUsername = username.trim();
    const cleanEmail = email.trim();
    const cleanLocation = locationLabel.trim();

    if (!cleanName) {
      setError("Podaj imię i nazwisko.");
      return;
    }
    if (cleanUsername.length < 3 || /\s/.test(cleanUsername)) {
      setError("Nazwa użytkownika musi mieć min. 3 znaki i nie może zawierać spacji.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Podaj poprawny adres e-mail.");
      return;
    }
    if (password.length < 6) {
      setError("Hasło powinno mieć co najmniej 6 znaków.");
      return;
    }
    if (!cleanLocation) {
      setError("Wpisz miejscowość lub kliknij przycisk „Moja lokalizacja”.");
      return;
    }

    setSubmitting(true);
    try {
      const userData = await authApi.register({
        name: cleanName,
        full_name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        password,
        location: {
          label: cleanLocation,
          lat: coords?.lat ?? 50.2945,
          lng: coords?.lng ?? 18.6714,
          source: usingGps ? "gps" : "manual",
        },
        is_verified_farmer: isFarmer,
        skills: initialSkills.map((s) => ({
          catalog_item_id: s.catalog_item_id,
          proficiency_level: s.proficiency_level,
          is_active: true,
        })),
      });
      onAuthSuccess(userData);
    } catch (err) {
      setError(err.message || "Nie udało się utworzyć konta.");
    } finally {
      setSubmitting(false);
    }
  }

  const availableInitialSkills = skillCatalog.filter(
    (item) => !initialSkills.some((added) => added.catalog_item_id === item.id),
  );

  return (
    <div className="auth-wrapper">
      <section className="auth-card">
        <div className="auth-segmented" role="tablist" aria-label="Tryb uwierzytelniania">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`auth-segmented-btn ${mode === "login" ? "active" : ""}`}
            onClick={() => switchMode("login")}
          >
            Logowanie
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`auth-segmented-btn ${mode === "register" ? "active" : ""}`}
            onClick={() => switchMode("register")}
          >
            Rejestracja
          </button>
        </div>

        <h2 className="auth-heading">
          {mode === "login" ? "Witaj ponownie" : "Utwórz nowe konto"}
        </h2>
        <p className="auth-lead">
          {mode === "login"
            ? "Zaloguj się, aby zarządzać umiejętnościami i wysyłać propozycje wymiany."
            : "Wypełnij podstawowe dane, aby dołączyć do lokalnego rynku wymiany."}
        </p>

        {error && <div className="alert-box alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {mode === "login" ? (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="auth-identifier">
                  E-mail lub nazwa użytkownika
                </label>
                <input
                  id="auth-identifier"
                  type="text"
                  className="auth-input"
                  placeholder="marek@barter.local lub marek_k"
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="auth-login-password">
                  Hasło
                </label>
                <div className="auth-password-wrap">
                  <input
                    id="auth-login-password"
                    type={showPassword ? "text" : "password"}
                    className="auth-input"
                    placeholder="Wpisz hasło"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? "Ukryj" : "Pokaż"}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="auth-fullname">
                  Imię i nazwisko
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  className="auth-input"
                  placeholder="np. Marek Kowalski"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  required
                />
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="auth-username">
                    Nazwa użytkownika
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    className="auth-input"
                    placeholder="np. marek_k"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="auth-email">
                    E-mail
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    className="auth-input"
                    placeholder="marek@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="auth-register-password">
                  Hasło
                </label>
                <div className="auth-password-wrap">
                  <input
                    id="auth-register-password"
                    type={showPassword ? "text" : "password"}
                    className="auth-input"
                    placeholder="Minimum 6 znaków"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? "Ukryj" : "Pokaż"}
                  </button>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="auth-location">
                  Lokalizacja
                </label>
                <div className="auth-location-row">
                  <input
                    id="auth-location"
                    type="text"
                    className="auth-input"
                    placeholder="np. Gliwice"
                    value={locationLabel}
                    onChange={(e) => handleLocationInputChange(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className={`auth-location-btn ${usingGps ? "active" : ""}`}
                    disabled={geoLoading}
                    onClick={handleUseMyLocation}
                  >
                    {geoLoading
                      ? "Pobieranie..."
                      : usingGps
                        ? "✓ Moja lokalizacja"
                        : "📍 Moja lokalizacja"}
                  </button>
                </div>
                {geoHint.text && (
                  <div className={`auth-geo-hint ${geoHint.type}`}>{geoHint.text}</div>
                )}
              </div>

              <label className={`auth-farmer-card ${isFarmer ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={isFarmer}
                  onChange={(e) => setIsFarmer(e.target.checked)}
                  style={{ width: "16px", height: "16px", margin: 0 }}
                />
                <span>🌾 Jestem lokalnym rolnikiem / wytwórcą</span>
              </label>

              <button
                type="button"
                className="auth-skills-toggle"
                onClick={() => setShowSkillsStep((prev) => !prev)}
              >
                <span>
                  ⚡ Dodaj startowe umiejętności (opcjonalnie
                  {initialSkills.length > 0 ? `: ${initialSkills.length}` : ""})
                </span>
                <span>{showSkillsStep ? "▲" : "▼"}</span>
              </button>

              {showSkillsStep && (
                <div className="selector-box offering" style={{ marginBottom: "16px" }}>
                  {availableInitialSkills.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        flexWrap: "wrap",
                        alignItems: "center",
                      }}
                    >
                      <select
                        className="field-select"
                        style={{ flex: "1 1 200px" }}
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
                        style={{ width: "160px" }}
                        value={selectedLevel}
                        onChange={(e) => setSelectedLevel(Number(e.target.value))}
                      >
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <option key={lvl} value={lvl}>
                            Poziom {lvl} — {LEVEL_LABELS[lvl]}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        onClick={handleAddInitialSkill}
                      >
                        + Dodaj
                      </button>
                    </div>
                  )}

                  {initialSkills.length > 0 && (
                    <div
                      style={{
                        marginTop: "10px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                      }}
                    >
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
              )}
            </>
          )}

          <button type="submit" className="auth-submit-btn" disabled={submitting}>
            {submitting
              ? "Przetwarzanie..."
              : mode === "login"
                ? "Zaloguj się"
                : "Załóż konto"}
          </button>
        </form>

        <div className="auth-footer">
          <div>
            {mode === "login" ? "Nie masz jeszcze konta? " : "Masz już konto? "}
            <button
              type="button"
              className="auth-link-btn"
              onClick={() => switchMode(mode === "login" ? "register" : "login")}
            >
              {mode === "login" ? "Zarejestruj się" : "Zaloguj się"}
            </button>
          </div>

          {isMockActive() && mode === "login" && (
            <button type="button" className="btn btn-sm" onClick={handleUseDemoAccount}>
              Użyj konta demo (marek@barter.local)
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
