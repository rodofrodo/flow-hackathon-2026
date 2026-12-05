import { MAX_BIO_LENGTH } from "../../config/constants.js";

export default function BioField({
  id = "bio-field",
  label = "Opis profilu",
  value,
  onChange,
  maxLength = MAX_BIO_LENGTH,
  placeholder = "Napisz czym się zajmujesz i czego szukasz na platformie...",
  templates = null,
  statusHint = null,
  meterTargetLen = 120,
  goodThreshold = 30,
}) {
  const trimmedLen = (value || "").trim().length;
  const percent = Math.min(100, Math.round((trimmedLen / meterTargetLen) * 100));

  return (
    <div className="field-group">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
          {(value || "").length} / {maxLength}
        </span>
      </div>

      <textarea
        id={id}
        className="field-textarea"
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />

      <div className="bio-meter-track" aria-hidden="true">
        <div
          className={`bio-meter-fill ${trimmedLen >= goodThreshold ? "good" : ""}`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {statusHint && (
        <div className="field-hint-row">
          <span className={`hint-pill hint-${statusHint.type}`}>{statusHint.text}</span>
        </div>
      )}

      {Array.isArray(templates) && templates.length > 0 && (
        <div className="prompt-chip-row">
          {templates.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              className="prompt-chip"
              onClick={() => onChange(tpl.text)}
            >
              {tpl.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
