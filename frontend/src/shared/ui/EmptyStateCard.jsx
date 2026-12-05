export default function EmptyStateCard({
  title,
  description,
  actionLabel,
  onAction,
  variant = "primary",
  compact = false,
}) {
  return (
    <section
      className="profile-card"
      style={{
        textAlign: "center",
        padding: compact ? "32px 20px" : "40px 20px",
        color: compact ? "#64748b" : "#475569",
      }}
    >
      {title && <h3 style={{ margin: "0 0 8px 0" }}>{title}</h3>}
      {description && (
        <p style={{ margin: actionLabel ? "0 0 16px 0" : 0, fontSize: "14px" }}>{description}</p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          className={`btn ${variant === "primary" ? "btn-primary" : "btn-sm"}`}
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
    </section>
  );
}
