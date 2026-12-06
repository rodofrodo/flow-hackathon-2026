import { VERIFICATION_STATUS_LABELS } from "../../config/constants.js";
import { getInitials } from "../utils/formatters.js";

const SIZE_CLASS = {
  xs: "avatar-circle-xs",
  sm: "avatar-circle-sm",
  md: "avatar-circle-md",
  lg: "avatar-circle-lg",
};

export default function Avatar({
  src,
  name,
  username,
  size = "md",
  alt,
  verificationStatus = null,
}) {
  const sizeClass = SIZE_CLASS[size] || SIZE_CLASS.md;
  const resolvedSize = SIZE_CLASS[size] ? size : "md";
  const isVerified =
    verificationStatus === "BUSINESS_VERIFIED" || verificationStatus === "CONTACT_VERIFIED";
  const toneClass =
    verificationStatus === "BUSINESS_VERIFIED" ? "verified-business" : "verified-contact";
  const verifiedLabel = isVerified
    ? VERIFICATION_STATUS_LABELS[verificationStatus] || "Zweryfikowane konto"
    : "";

  const avatarNode = src ? (
    <img src={src} alt={alt || name || "Awatar"} className={sizeClass} />
  ) : (
    <div className={`${sizeClass} avatar-initials`}>{getInitials(name, username)}</div>
  );

  if (!isVerified) {
    return avatarNode;
  }

  return (
    <span
      className={`avatar-wrap avatar-wrap-${resolvedSize} is-verified ${toneClass}`}
      title={verifiedLabel}
      aria-label={verifiedLabel}
    >
      <span className="avatar-verified-ring" aria-hidden="true" />
      <span className="avatar-verified-inner">{avatarNode}</span>
      <span className="avatar-verified-check" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none">
          <path
            d="M3.8 8.3 6.6 11l5.6-5.8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </span>
  );
}
