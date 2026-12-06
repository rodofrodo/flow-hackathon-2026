import { CollapseReveal } from "../../../shared/ui/index.js";
import { STRENGTH_META } from "../passwordUtils.js";

export default function PasswordStrength({ evaluation, open }) {
  const meta = STRENGTH_META[evaluation.score];

  return (
    <CollapseReveal open={open}>
      <div className="strength-meter" aria-hidden="true">
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className={`strength-segment ${evaluation.score >= seg ? meta.cls : ""}`}
          />
        ))}
      </div>
      <div className="strength-checks">
        <div className="strength-tags">
          <span className={`strength-tag ${evaluation.hasMinLength ? "met" : ""}`}>
            {evaluation.hasMinLength ? "✓" : "•"} 8+ znaków
          </span>
          <span className={`strength-tag ${evaluation.hasDigit ? "met" : ""}`}>
            {evaluation.hasDigit ? "✓" : "•"} Cyfra
          </span>
          <span className={`strength-tag ${evaluation.hasUpper ? "met" : ""}`}>
            {evaluation.hasUpper ? "✓" : "•"} Wielka litera
          </span>
        </div>
        <span
          className={`hint-pill ${
            evaluation.score >= 3
              ? "hint-ok"
              : evaluation.score === 2
                ? "hint-warn"
                : "hint-neutral"
          }`}
        >
          {meta.label}
        </span>
      </div>
    </CollapseReveal>
  );
}
