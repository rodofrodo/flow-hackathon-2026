import { useState } from "react";
import { authApi } from "../services/api";
import { isMockActive } from "../services/apiClient";

const QUICK_CITIES = ["Gliwice", "Katowice", "Kraków"];

const STRENGTH_META = {
  0: { label: "Wpisz hasło", cls: "" },
  1: { label: "Słabe", cls: "lvl-1" },
  2: { label: "Średnie", cls: "lvl-2" },
  3: { label: "Dobre", cls: "lvl-3" },
  4: { label: "Silne", cls: "lvl-4" },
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

function evaluatePassword(pwd) {
  const hasMinLength = pwd.length >= 6;
  const hasDigit = /\d/.test(pwd);
  const hasUpper = /[A-ZĄĆĘŁŃÓŚŹŻ]/.test(pwd);
  const hasLong = pwd.length >= 10;

  let score = 0;
  if (pwd.length > 0) {
    score = 1;
    if (hasMinLength) score = 2;
    if (hasMinLength && (hasDigit || hasUpper)) score = 3;
    if (hasMinLength && hasDigit && (hasUpper || hasLong)) score = 4;
  }

  return { score, hasMinLength, hasDigit, hasUpper };
}

export default function AuthPanel({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");

  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [focusedField, setFocusedField] = useState("");
  const [touched, setTouched] = useState({});

  const [locationLabel, setLocationLabel] = useState("");
  const [coords, setCoords] = useState(null);
  const [usingGps, setUsingGps] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoHint, setGeoHint] = useState({ type: "", text: "" });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function markTouched(field) {
    setFocusedField("");
    setTouched((prev) => ({ ...prev, [field]: true }));
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setTouched({});
    setFocusedField("");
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

  function handleQuickCity(city) {
    setLocationLabel(city);
    setUsingGps(false);
    setCoords(null);
    setGeoHint({ type: "ok", text: `✓ Wybrano lokalizację: ${city}` });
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
    setGeoHint({ type: "neutral", text: "Pobieranie bieżącej lokalizacji..." });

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
          type: "ok",
          text: city
            ? `✓ Wykryto: ${city} (GPS aktywny)`
            : "✓ Pobrano bieżącą lokalizację z przeglądarki",
        });
        setGeoLoading(false);
      },
      () => {
        setUsingGps(false);
        setGeoLoading(false);
        setGeoHint({
          type: "error",
          text: "Brak zgody lub sygnału GPS — wpisz miejscowość ręcznie.",
        });
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  // Live validation states
  const cleanName = fullName.trim();
  const hasTwoWords = cleanName.split(/\s+/).filter(Boolean).length >= 2;
  const showNameHint = hasTwoWords || focusedField === "fullName" || cleanName.length > 0;
  const nameInputClass =
    cleanName.length === 0
      ? ""
      : hasTwoWords
        ? "is-valid"
        : touched.fullName
          ? "is-invalid"
          : "";

  const cleanUsername = username.trim();
  const usernameHasSpaces = /\s/.test(username);
  const usernameValid = cleanUsername.length >= 3 && !usernameHasSpaces;
  const showUsernameHint =
    usernameHasSpaces ||
    usernameValid ||
    cleanUsername.length > 0 ||
    focusedField === "username";
  const usernameInputClass =
    username.length === 0
      ? ""
      : usernameValid
        ? "is-valid"
        : usernameHasSpaces || touched.username
          ? "is-invalid"
          : "";

  const cleanEmail = email.trim();
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const showEmailHint =
    emailValid || (touched.email && cleanEmail.length > 0) || focusedField === "email";
  const emailInputClass =
    cleanEmail.length === 0
      ? ""
      : emailValid
        ? "is-valid"
        : touched.email
          ? "is-invalid"
          : "";

  const pwdEval = evaluatePassword(password);
  const pwdMeta = STRENGTH_META[pwdEval.score];
  const showPasswordMeter = password.length > 0 || focusedField === "password";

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
        onAuthSuccess(userData, { isNewUser: false });
      } catch (err) {
        setError(err.message || "Nie udało się zalogować.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!cleanName) {
      setError("Podaj imię i nazwisko.");
      return;
    }
    if (!usernameValid) {
      setError("Nazwa użytkownika musi mieć min. 3 znaki i nie może zawierać spacji.");
      return;
    }
    if (!emailValid) {
      setError("Podaj poprawny adres e-mail.");
      return;
    }
    if (!pwdEval.hasMinLength) {
      setError("Hasło powinno mieć co najmniej 6 znaków.");
      return;
    }
    if (!locationLabel.trim()) {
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
          label: locationLabel.trim(),
          lat: coords?.lat ?? 50.2945,
          lng: coords?.lng ?? 18.6714,
          source: usingGps ? "gps" : "manual",
        },
      });
      onAuthSuccess(userData, { isNewUser: true });
    } catch (err) {
      setError(err.message || "Nie udało się utworzyć konta.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <section className="auth-card">
        <div
          className={`auth-segmented ${mode === "register" ? "register" : ""}`}
          role="tablist"
          aria-label="Tryb uwierzytelniania"
        >
          <span className="auth-segmented-thumb" aria-hidden="true" />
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
            : "Wpisz dane konta — po utworzeniu przejdziesz przez krótki samouczek profilu."}
        </p>

        {error && <div className="alert-box alert-error">{error}</div>}

        <form key={mode} className="auth-form-body" onSubmit={handleSubmit}>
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
                  className={`auth-input ${nameInputClass}`}
                  placeholder="Marek Kowalski"
                  value={fullName}
                  onFocus={() => setFocusedField("fullName")}
                  onBlur={() => markTouched("fullName")}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  required
                />
                <div className={`collapse-reveal ${showNameHint ? "open" : ""}`}>
                  <div className="collapse-reveal-inner">
                    <div className="field-hint-row">
                      {hasTwoWords ? (
                        <span className="hint-pill hint-ok">✓ Wyświetlane jako „{cleanName}”</span>
                      ) : (
                        <span className="hint-pill hint-neutral">
                          Podaj imię i nazwisko widoczne przy ogłoszeniach
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="auth-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="auth-username">
                    Nazwa użytkownika
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    className={`auth-input ${usernameInputClass}`}
                    placeholder="marek_k"
                    value={username}
                    onFocus={() => setFocusedField("username")}
                    onBlur={() => markTouched("username")}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                  />
                  <div className={`collapse-reveal ${showUsernameHint ? "open" : ""}`}>
                    <div className="collapse-reveal-inner">
                      <div className="field-hint-row">
                        {usernameHasSpaces ? (
                          <span className="hint-pill hint-error">✕ Bez spacji</span>
                        ) : usernameValid ? (
                          <span className="hint-pill hint-ok">✓ @{cleanUsername}</span>
                        ) : cleanUsername.length > 0 ? (
                          <span className="hint-pill hint-warn">
                            Jeszcze {3 - cleanUsername.length} zn. (min. 3)
                          </span>
                        ) : (
                          <span className="hint-pill hint-neutral">Twój unikalny @handle</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="auth-email">
                    E-mail
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    className={`auth-input ${emailInputClass}`}
                    placeholder="marek@example.com"
                    value={email}
                    onFocus={() => setFocusedField("email")}
                    onBlur={() => markTouched("email")}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                  <div className={`collapse-reveal ${showEmailHint ? "open" : ""}`}>
                    <div className="collapse-reveal-inner">
                      <div className="field-hint-row">
                        {emailValid ? (
                          <span className="hint-pill hint-ok">✓ Poprawny e-mail</span>
                        ) : touched.email && cleanEmail.length > 0 ? (
                          <span className="hint-pill hint-error">Sprawdź format adresu</span>
                        ) : (
                          <span className="hint-pill hint-neutral">Do logowania i powiadomień</span>
                        )}
                      </div>
                    </div>
                  </div>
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
                    className={`auth-input ${
                      password.length === 0 ? "" : pwdEval.hasMinLength ? "is-valid" : "is-invalid"
                    }`}
                    placeholder="Utwórz silne hasło"
                    value={password}
                    onFocus={() => setFocusedField("password")}
                    onBlur={() => markTouched("password")}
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

                <div className={`collapse-reveal ${showPasswordMeter ? "open" : ""}`}>
                  <div className="collapse-reveal-inner">
                    <div className="strength-meter" aria-hidden="true">
                      {[1, 2, 3, 4].map((seg) => (
                        <div
                          key={seg}
                          className={`strength-segment ${pwdEval.score >= seg ? pwdMeta.cls : ""}`}
                        />
                      ))}
                    </div>
                    <div className="strength-checks">
                      <div className="strength-tags">
                        <span className={`strength-tag ${pwdEval.hasMinLength ? "met" : ""}`}>
                          {pwdEval.hasMinLength ? "✓" : "•"} 6+ znaków
                        </span>
                        <span className={`strength-tag ${pwdEval.hasDigit ? "met" : ""}`}>
                          {pwdEval.hasDigit ? "✓" : "•"} Cyfra
                        </span>
                        <span className={`strength-tag ${pwdEval.hasUpper ? "met" : ""}`}>
                          {pwdEval.hasUpper ? "✓" : "•"} Wielka litera
                        </span>
                      </div>
                      <span
                        className={`hint-pill ${
                          pwdEval.score >= 3
                            ? "hint-ok"
                            : pwdEval.score === 2
                              ? "hint-warn"
                              : "hint-neutral"
                        }`}
                      >
                        {pwdMeta.label}
                      </span>
                    </div>
                  </div>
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
                    className={`auth-input ${locationLabel.trim() ? "is-valid" : ""}`}
                    placeholder="Wpisz miasto lub użyj GPS"
                    value={locationLabel}
                    onFocus={() => setFocusedField("location")}
                    onBlur={() => markTouched("location")}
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

                {geoHint.text ? (
                  <div className="field-hint-row" style={{ marginTop: "6px" }}>
                    <span className={`hint-pill hint-${geoHint.type || "neutral"}`}>
                      {geoHint.text}
                    </span>
                  </div>
                ) : !locationLabel.trim() ? (
                  <div className="quick-city-row">
                    <span style={{ fontSize: "11px", color: "#64748b" }}>Szybki wybór:</span>
                    {QUICK_CITIES.map((city) => (
                      <button
                        key={city}
                        type="button"
                        className="quick-city-btn"
                        onClick={() => handleQuickCity(city)}
                      >
                        {city}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="field-hint-row" style={{ marginTop: "6px" }}>
                    <span className="hint-pill hint-ok">
                      ✓ Używane do obliczania odległości w ogłoszeniach
                    </span>
                  </div>
                )}
              </div>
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
