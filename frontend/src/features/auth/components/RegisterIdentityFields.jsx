import { ACCOUNT_TYPE_LABELS } from "../../../config/constants.js";

export default function RegisterIdentityFields({
  accountType,
  onAccountTypeChange,
  displayName,
  onDisplayNameChange,
  companyName,
  onCompanyNameChange,
  nip,
  onNipChange,
}) {
  return (
    <>
      <div className="field-group">
        <span className="field-label">Typ konta</span>
        <div className="flex-row">
          {["BUSINESS", "PRIVATE"].map((typeKey) => (
            <button
              key={typeKey}
              type="button"
              className={`btn btn-sm ${accountType === typeKey ? "btn-primary" : ""}`}
              onClick={() => onAccountTypeChange(typeKey)}
            >
              {ACCOUNT_TYPE_LABELS[typeKey]}
            </button>
          ))}
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="auth-display-name">
          {accountType === "BUSINESS" ? "Osoba kontaktowa" : "Imię i nazwisko"}
        </label>
        <input
          id="auth-display-name"
          type="text"
          className="auth-input"
          placeholder="Jan Kowalski"
          value={displayName}
          onChange={(e) => onDisplayNameChange(e.target.value)}
          autoComplete="name"
          required
        />
      </div>

      {accountType === "BUSINESS" && (
        <div className="auth-grid-2">
          <div className="field-group">
            <label className="field-label" htmlFor="auth-company-name">
              Nazwa warsztatu / firmy
            </label>
            <input
              id="auth-company-name"
              type="text"
              className="auth-input"
              placeholder="TurboSerwis Gliwice Sp. z o.o."
              value={companyName}
              onChange={(e) => onCompanyNameChange(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="auth-nip">
              NIP (opcjonalnie na start)
            </label>
            <input
              id="auth-nip"
              type="text"
              className="auth-input"
              placeholder="np. 123-456-32-18"
              value={nip}
              onChange={(e) => onNipChange(e.target.value)}
            />
          </div>
        </div>
      )}
    </>
  );
}
