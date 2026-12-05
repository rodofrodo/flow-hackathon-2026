import { useEscapeKey } from "../hooks/useEscapeKey.js";

export default function Modal({
  title,
  subtitle,
  ariaLabel,
  wide = false,
  onClose,
  children,
}) {
  useEscapeKey(onClose);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal-content ${wide ? "modal-wide" : ""}`}>
        <div className="panel-card-header">
          <div className="min-w-0">
            <h3 className="card-title-lg">{title}</h3>
            {subtitle && <p className="app-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Zamknij okno"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
