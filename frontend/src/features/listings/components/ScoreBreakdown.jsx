import { CollapseReveal } from "../../../shared/ui/index.js";

export default function ScoreBreakdown({
  breakdown,
  open,
  skillsLabel = "Twoje umiejętności",
  showMatchedSkills = false,
}) {
  if (!breakdown) return null;

  return (
    <CollapseReveal open={open}>
      <div className="match-breakdown-box">
        <div>
          • Punkty za zasoby: <strong>+{breakdown.items_points} pkt</strong>
        </div>
        <div>
          • {skillsLabel}: <strong>+{breakdown.passive_skills_points} pkt</strong>
        </div>
        {breakdown.sponsor_bonus > 0 && (
          <div>
            • Bonus partnera: <strong>+{breakdown.sponsor_bonus} pkt</strong>
          </div>
        )}
        <div>
          • Zgodność terminu i odległości: <strong>×{breakdown.time_factor}</strong> /{" "}
          <strong>×{breakdown.geo_factor}</strong>
        </div>
        {showMatchedSkills && breakdown.matched_skills?.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
            <span style={{ color: "#166534", fontWeight: 600, alignSelf: "center" }}>
              Dopasowane umiejętności:
            </span>
            {breakdown.matched_skills.map((skillLabel) => (
              <span key={skillLabel} className="pill-badge pill-green">
                ✓ {skillLabel}
              </span>
            ))}
          </div>
        )}
      </div>
    </CollapseReveal>
  );
}
