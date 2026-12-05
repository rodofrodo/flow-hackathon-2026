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
      className={`profile-card ${compact ? "empty-state-compact" : "empty-state-card"}`}
    >
      {title && <h3 className="card-title-md">{title}</h3>}
      {description && (
        <p className={`text-sm ${actionLabel ? "mb-md" : "mb-0"}`}>{description}</p>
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
