export default function SkillImpactBanner({
  title,
  badgeText,
  points,
  maxPoints = 160,
}) {
  const impactPercent = Math.min(100, Math.round((points / maxPoints) * 100));

  return (
    <div className="impact-banner">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <span style={{ fontSize: "13px", fontWeight: 700, color: "#166534" }}>{title}</span>
        <span className="pill-badge pill-green">{badgeText}</span>
      </div>
      <div className="impact-meter-track" aria-hidden="true">
        <div className="impact-meter-fill" style={{ width: `${impactPercent}%` }} />
      </div>
    </div>
  );
}
