export default function AuthRequiredCard({
  title,
  message,
  buttonLabel = "Przejdź do logowania",
  onRequireAuth,
}) {
  return (
    <section className="profile-card">
      <div className="panel-card-header">
        <h2>{title}</h2>
      </div>
      <div className="alert-box alert-info">{message}</div>
      <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
        {buttonLabel}
      </button>
    </section>
  );
}
