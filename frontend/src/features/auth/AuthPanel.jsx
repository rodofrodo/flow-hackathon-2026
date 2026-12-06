import { useState } from "react";
import { authApi, locationsApi } from "../../services/api/index.js";
import { CollapseReveal } from "../../shared/ui/index.js";
import LocationCityField from "./components/LocationCityField.jsx";
import PasswordStrength from "./components/PasswordStrength.jsx";
import RegisterIdentityFields from "./components/RegisterIdentityFields.jsx";
import { evaluatePassword } from "./passwordUtils.js";
import { useGeolocation } from "./useGeolocation.js";

export default function AuthPanel({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [accountType, setAccountType] = useState("BUSINESS");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [nip, setNip] = useState("");
  const [city, setCity] = useState("");

  const [focusedField, setFocusedField] = useState("");
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const geo = useGeolocation(setCity);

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

  const cleanEmail = email.trim();
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const showEmailHint =
    emailValid || (touched.email && cleanEmail.length > 0) || focusedField === "email";
  const emailInputClass =
    cleanEmail.length === 0 ? "" : emailValid ? "is-valid" : touched.email ? "is-invalid" : "";

  const cleanDisplayName = displayName.trim();
  const cleanCompanyName = companyName.trim();
  const pwdEval = evaluatePassword(password);
  const showPasswordMeter = password.length > 0 || focusedField === "password";

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (mode === "login") {
      if (!emailValid || !password) {
        setError("Podaj poprawny adres e-mail i hasło.");
        return;
      }

      setSubmitting(true);
      try {
        const authData = await authApi.login({ email: cleanEmail, password });
        onAuthSuccess(authData.user);
      } catch (err) {
        setError(err.message || "Nie udało się zalogować.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (cleanDisplayName.length < 2) {
      setError("Podaj imię i nazwisko lub nazwę kontaktową (min. 2 znaki).");
      return;
    }
    if (accountType === "BUSINESS" && !cleanCompanyName) {
      setError("Dla konta firmowego podaj nazwę warsztatu lub firmy.");
      return;
    }
    if (!emailValid) {
      setError("Podaj poprawny adres e-mail.");
      return;
    }
    if (!pwdEval.hasMinLength) {
      setError("Hasło musi mieć co najmniej 8 znaków.");
      return;
    }
    const cleanCity = city.trim();
    if (!cleanCity) {
      setError("Wpisz polską miejscowość lub kliknij „Moja lokalizacja”.");
      return;
    }

    setSubmitting(true);
    try {
      const cityCheck = await locationsApi.searchPolishCities(cleanCity, 1);
      if (!cityCheck?.exact_match) {
        setError(
          cityCheck?.ambiguous
            ? "W Polsce jest kilka miejscowości o tej nazwie — wybierz wariant z województwem z listy."
            : "Podaj istniejącą polską miejscowość (np. Warszawa, Kraków, Gliwice).",
        );
        return;
      }
      const authData = await authApi.register({
        email: cleanEmail,
        password,
        account_type: accountType,
        display_name: cleanDisplayName,
        company_name: accountType === "BUSINESS" ? cleanCompanyName : null,
        nip: accountType === "BUSINESS" && nip.trim() ? nip.trim() : null,
        city: cityCheck.canonical_city || cleanCity,
        location_lat: geo.coords?.lat ?? null,
        location_lng: geo.coords?.lng ?? null,
      });
      onAuthSuccess(authData.user);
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
          {mode === "login" ? "Logowanie do AutoCore" : "Załóż konto w AutoCore"}
        </h2>
        <p className="auth-lead">
          {mode === "login"
            ? "Zaloguj się kontem warsztatu B2B lub kontem prywatnym."
            : "Wymiana części samochodowych i usług motoryzacyjnych w Polsce."}
        </p>

        {error && (
          <div className="alert-box alert-error" role="alert">
            {error}
          </div>
        )}

        <form key={mode} className="auth-form-body" onSubmit={handleSubmit}>
          {mode === "register" && (
            <RegisterIdentityFields
              accountType={accountType}
              onAccountTypeChange={setAccountType}
              displayName={displayName}
              onDisplayNameChange={setDisplayName}
              companyName={companyName}
              onCompanyNameChange={setCompanyName}
              nip={nip}
              onNipChange={setNip}
            />
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="auth-email">
              Adres e-mail
            </label>
            <input
              id="auth-email"
              type="email"
              className={`auth-input ${mode === "register" ? emailInputClass : ""}`}
              placeholder="kontakt@warsztat.pl"
              value={email}
              onFocus={() => setFocusedField("email")}
              onBlur={() => markTouched("email")}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
            {mode === "register" && (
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
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="auth-password">
              Hasło
            </label>
            <div className="auth-password-wrap">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                className={`auth-input ${
                  mode === "register" && password.length > 0
                    ? pwdEval.hasMinLength
                      ? "is-valid"
                      : "is-invalid"
                    : ""
                }`}
                placeholder={mode === "login" ? "Wpisz hasło" : "Minimum 8 znaków"}
                value={password}
                onFocus={() => setFocusedField("password")}
                onBlur={() => markTouched("password")}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
              />
              <button
                type="button"
                className="auth-password-toggle"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? "Ukryj" : "Pokaż"}
              </button>
            </div>

            {mode === "register" && (
              <PasswordStrength evaluation={pwdEval} open={showPasswordMeter} />
            )}
          </div>

          {mode === "register" && (
            <LocationCityField city={city} onCityChange={setCity} geo={geo} />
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
        </div>
      </section>
    </div>
  );
}
