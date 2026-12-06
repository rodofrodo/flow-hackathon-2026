import { VERIFICATION_STATUS_LABELS } from "../../../config/constants.js";

export default function VerifiedBadge({ verificationStatus }) {
  if (!verificationStatus || verificationStatus === "UNVERIFIED") {
    return null;
  }

  const label = VERIFICATION_STATUS_LABELS[verificationStatus] || "Zweryfikowane konto";
  const isBusinessVerified = verificationStatus === "BUSINESS_VERIFIED";
  const color = isBusinessVerified ? "#16a34a" : "#0284c7";

  return (
    <span
      className="verified-icon-badge"
      title={label}
      aria-label={label}
      style={{ color }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 2.25c1.1 0 2.08.56 2.68 1.41a3.27 3.27 0 0 1 3.74 1.54c.62 1.07.56 2.38-.05 3.38.9.72 1.38 1.9 1.13 3.09a3.27 3.27 0 0 1-1.88 2.32c.24 1.14-.14 2.36-1.06 3.16a3.27 3.27 0 0 1-2.96.69 3.27 3.27 0 0 1-3.2 0 3.27 3.27 0 0 1-2.96-.69 3.27 3.27 0 0 1-1.06-3.16 3.27 3.27 0 0 1-1.88-2.32 3.27 3.27 0 0 1 1.13-3.09 3.27 3.27 0 0 1-.05-3.38 3.27 3.27 0 0 1 3.74-1.54A3.27 3.27 0 0 1 12 2.25Zm3.82 7.57a.85.85 0 0 0-1.2 0l-3.47 3.47-1.77-1.77a.85.85 0 0 0-1.2 1.2l2.37 2.37a.85.85 0 0 0 1.2 0l4.07-4.07a.85.85 0 0 0 0-1.2Z" />
      </svg>
    </span>
  );
}
