import { useEffect, useId, useRef } from "react";
import { useEscapeKey } from "../hooks/useEscapeKey.js";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({
  title,
  subtitle,
  ariaLabel,
  wide = false,
  hideHeader = false,
  className = "",
  onClose,
  children,
}) {
  const headingId = useId();
  const panelRef = useRef(null);
  useEscapeKey(onClose);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus && typeof previousFocus.focus === "function") {
        previousFocus.focus();
      }
    };
  }, []);

  function handleKeyDown(event) {
    if (event.key !== "Tab" || !panelRef.current) return;
    const focusables = panelRef.current.querySelectorAll(FOCUSABLE_SELECTOR);
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={!hideHeader && title ? headingId : undefined}
      aria-label={hideHeader || !title ? ariaLabel || title : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`modal-content ${wide ? "modal-wide" : ""} ${className}`.trim()}
      >
        {!hideHeader && (
          <div className="panel-card-header">
            <div className="min-w-0">
              <h3 id={headingId} className="card-title-lg">
                {title}
              </h3>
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
        )}

        {children}
      </div>
    </div>
  );
}
