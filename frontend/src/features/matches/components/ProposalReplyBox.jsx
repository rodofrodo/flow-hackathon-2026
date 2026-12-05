import { MAX_MESSAGE_LENGTH } from "../../../config/constants.js";

export default function ProposalReplyBox({
  quickReplies,
  draft,
  onDraftChange,
  onSend,
  placeholder,
  sendLabel = "Wyślij wiadomość",
  busy = false,
  children,
}) {
  return (
    <div className="proposal-reply-box">
      <div className="prompt-chip-row" style={{ marginBottom: "8px" }}>
        {quickReplies.map((qr) => (
          <button
            key={qr.label}
            type="button"
            className="prompt-chip"
            onClick={() => onDraftChange(qr.text)}
          >
            {qr.label}
          </button>
        ))}
      </div>

      <div className="proposal-reply-row">
        <input
          type="text"
          className="auth-input"
          style={{ flex: "1 1 220px", height: "38px" }}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={placeholder}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
        />
        <button
          type="button"
          className="btn btn-sm"
          disabled={busy || !draft.trim()}
          onClick={onSend}
        >
          {sendLabel}
        </button>
      </div>

      {children}
    </div>
  );
}
