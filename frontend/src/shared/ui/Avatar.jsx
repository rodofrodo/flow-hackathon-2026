import { getInitials } from "../utils/formatters.js";

const SIZE_CLASS = {
  xs: "avatar-circle-xs",
  sm: "avatar-circle-sm",
  md: "avatar-circle-md",
  lg: "avatar-circle-lg",
};

export default function Avatar({ src, name, username, size = "md", alt }) {
  const sizeClass = SIZE_CLASS[size] || SIZE_CLASS.md;

  if (src) {
    return <img src={src} alt={alt || name || "Awatar"} className={sizeClass} />;
  }

  return <div className={`${sizeClass} avatar-initials`}>{getInitials(name, username)}</div>;
}
