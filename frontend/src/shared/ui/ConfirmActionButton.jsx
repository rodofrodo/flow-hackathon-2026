import { useState } from "react";

export default function ConfirmActionButton({
  label,
  confirmLabel,
  busyLabel = "Przetwarzanie...",
  cancelLabel = "Anuluj",
  buttonClass = "btn btn-danger btn-sm",
  disabled = false,
  busy = false,
  onConfirm,
}) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        className={buttonClass}
        disabled={disabled || busy}
        onClick={() => setConfirming(true)}
      >
        {label}
      </button>
    );
  }

  return (
    <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
      <button
        type="button"
        className="btn btn-danger btn-sm"
        disabled={disabled || busy}
        onClick={async () => {
          await onConfirm();
          setConfirming(false);
        }}
      >
        {busy ? busyLabel : confirmLabel}
      </button>
      <button
        type="button"
        className="btn btn-sm"
        disabled={disabled || busy}
        onClick={() => setConfirming(false)}
      >
        {cancelLabel}
      </button>
    </span>
  );
}
