import { useState } from "react";
import { AUTH_QUICK_CITIES, DEFAULT_LOCATION } from "../../config/constants.js";
import { authApi } from "../../services/api/index.js";
import { CollapseReveal } from "../../shared/ui/index.js";
import PasswordStrength from "./components/PasswordStrength.jsx";
import { evaluatePassword } from "./passwordUtils.js";
import { useGeolocation } from "./useGeolocation.js";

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

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const geo = useGeolocation(setLocationLabel);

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

  const cleanName = fullName.trim();
  const hasTwoWords = cleanName.split(/\s+/).filter(Boolean).length >= 2;
  const showNameHint = hasTwoWords || focusedField === "fullName" || cleanName.length > 0;
  const nameInputClass =
    cleanName.length === 0 ? "" : hasTwoWords ? "is-valid" : touched.fullName ? "is-invalid" : "";

  const cleanUsername = username.trim();
  const usernameHasSpaces = /\s/.test(username);
  const usernameValid = cleanUsername.length >= 3 && !usernameHasSpaces;
  const showUsernameHint =
    usernameHasSpaces || usernameValid || cleanUsername.length > 0 || focusedField === "username";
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
    cleanEmail.length === 0 ? "" : emailValid ? "is-valid" : touched.email ? "is-invalid" : "";

  const pwdEval = evaluatePassword(password);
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
          lat: geo.coords?.lat ?? DEFAULT_LOCATION.lat,
          lng: geo.coords?.lng ?? DEFAULT_LOCATION.lng,
          source: geo.usingGps ? "gps" : "manual",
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
          {["login", "register"].map((tabMode) => (
            <button
              key={tabMode}
              type="button"
              role="tab"
              aria-selected={mode === tabMode}
              className={`auth-segmented-btn ${mode === tabMode ? "active" : ""}`}
              onClick={() => switchMode(tabMode)}
            >
              {tabMode === "login" ? "Logowanie" : "Rejestracja"}
            </button>
          ))}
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
                <CollapseReveal open={showNameHint}>
                  <div className="field-hint-row">
                    {hasTwoWords ? (
                      <span className="hint-pill hint-ok">✓ Wyświetlane jako „{cleanName}”</span>
                    ) : (
                      <span className="hint-pill hint-neutral">
                        Podaj imię i nazwisko widoczne przy ogłoszeniach
                      </span>
                    )}
                  </div>
                </CollapseReveal>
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
                  <CollapseReveal open={showUsernameHint}>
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
                        <span className="hint-pill hint-neutral">Twój unikalny login</span>
                      )}
                    </div>
                  </CollapseReveal>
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
                  <CollapseReveal open={showEmailHint}>
                    <div className="field-hint-row">
                      {emailValid ? (
                        <span className="hint-pill hint-ok">✓ Poprawny e-mail</span>
                      ) : touched.email && cleanEmail.length > 0 ? (
                        <span className="hint-pill hint-error">Sprawdź format adresu</span>
                      ) : (
                        <span className="hint-pill hint-neutral">Do logowania i powiadomień</span>
                      )}
                    </div>
                  </CollapseReveal>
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

                <PasswordStrength evaluation={pwdEval} open={showPasswordMeter} />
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
                    onChange={(e) => {
                      setLocationLabel(e.target.value);
                      geo.resetGps();
                    }}
                    required
                  />
                  <button
                    type="button"
                    className={`auth-location-btn ${geo.usingGps ? "active" : ""}`}
                    disabled={geo.geoLoading}
                    onClick={geo.detectLocation}
                  >
                    {geo.geoLoading
                      ? "Pobieranie..."
                      : geo.usingGps
                        ? "✓ Moja lokalizacja"
                        : "📍 Moja lokalizacja"}
                  </button>
                </div>

                {geo.geoHint.text ? (
                  <div className="field-hint-row" style={{ marginTop: "6px" }}>
                    <span className={`hint-pill hint-${geo.geoHint.type || "neutral"}`}>
                      {geo.geoHint.text}
                    </span>
                  </div>
                ) : !locationLabel.trim() ? (
                  <div className="quick-city-row">
                    <span style={{ fontSize: "11px", color: "#64748b" }}>Szybki wybór:</span>
                    {AUTH_QUICK_CITIES.map((city) => (
                      <button
                        key={city}
                        type="button"
                        className="quick-city-btn"
                        onClick={() => geo.selectQuickCity(city)}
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

          {mode === "login" && (
            <button type="button" className="btn btn-sm" onClick={handleUseDemoAccount}>
              Użyj konta testowego (marek@barter.local)
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
