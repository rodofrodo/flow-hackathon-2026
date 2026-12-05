export default function SkillImpactBanner({
  title,
  badgeText,
  points,
  maxPoints = 160,
}) {
  const impactPercent = Math.min(100, Math.round((points / maxPoints) * 100));

  return (
    <div className="impact-banner">
      <div className="flex-between">
        <span className="text-sm text-success-bold">{title}</span>
        <span className="pill-badge pill-green">{badgeText}</span>
      </div>
      <div className="impact-meter-track" aria-hidden="true">
        <div className="impact-meter-fill" style={{ width: `${impactPercent}%` }} />
      </div>
    </div>
  );
}
