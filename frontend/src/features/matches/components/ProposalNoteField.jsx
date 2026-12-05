import { MAX_PROPOSAL_NOTE_LENGTH, QUICK_PROPOSAL_NOTES } from "../../../config/constants.js";

export default function ProposalNoteField({
  id,
  label,
  value,
  onChange,
  placeholder,
  chipsAbove = false,
}) {
  const chipsRow = (
    <div className="prompt-chip-row">
      {QUICK_PROPOSAL_NOTES.map((item) => (
        <button
          key={item.label}
          type="button"
          className="prompt-chip"
          onClick={() => onChange(item.text)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="field-group">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
          {value.length} / {MAX_PROPOSAL_NOTE_LENGTH}
        </span>
      </div>

      {chipsAbove && chipsRow}

      <textarea
        id={id}
        className="field-textarea"
        maxLength={MAX_PROPOSAL_NOTE_LENGTH}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />

      {!chipsAbove && chipsRow}
    </div>
  );
}
