import { LEVEL_DESCRIPTIONS } from "../../../config/constants.js";

export default function SkillLevelButtons({
  skillName,
  value,
  onChange,
}) {
  return (
    <div className="level-buttons" role="group" aria-label={`Poziom dla ${skillName}`}>
      {[1, 2, 3, 4, 5].map((lvl) => (
        <button
          key={lvl}
          type="button"
          title={LEVEL_DESCRIPTIONS[lvl]}
          className={`level-btn ${value === lvl ? "active" : ""}`}
          onClick={() => onChange(lvl)}
        >
          {lvl}
        </button>
      ))}
    </div>
  );
}
