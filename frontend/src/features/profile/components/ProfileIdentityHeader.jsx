import {
  ACCOUNT_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "../../../config/constants.js";
import { getMediaUrl } from "../../../services/api/index.js";
import { Avatar } from "../../../shared/ui/index.js";

export default function ProfileIdentityHeader({
  account,
  avatarMediaId = account?.avatar_media_id,
  showHeading = true,
  showEmail = false,
  showFulfillment = false,
}) {
  if (!account) return null;
  const titleName = account.company_name || account.display_name;
  const isBusinessVerified = account.verification_status === "BUSINESS_VERIFIED";

  return (
    <div className="profile-identity">
      <Avatar src={getMediaUrl(avatarMediaId)} name={titleName} size="md" />

      <div>
        <div className="profile-name-row">
          {showHeading && <h2 className="profile-name">{titleName}</h2>}
          <span className="pill-badge pill-blue">
            {ACCOUNT_TYPE_LABELS[account.account_type] || account.account_type}
          </span>
          {showHeading ? (
            isBusinessVerified && (
              <span className="pill-badge pill-green">✓ Firma zweryfikowana</span>
            )
          ) : (
            <span className={`pill-badge ${isBusinessVerified ? "pill-green" : "pill-gray"}`}>
              {VERIFICATION_STATUS_LABELS[account.verification_status] ||
                account.verification_status}
            </span>
          )}
        </div>

        <div className="profile-meta-pills">
          <span className="profile-meta-pill">👤 {account.display_name}</span>
          <span className="profile-meta-pill">📍 {account.city || "Polska"}</span>
          {account.nip && <span className="profile-meta-pill">🏢 NIP: {account.nip}</span>}
          {showEmail && account.email && (
            <span className="profile-meta-pill">✉ {account.email}</span>
          )}
          {showFulfillment && (
            <span className="profile-meta-pill">
              {account.supports_shipping
                ? `📦 Wysyłka PL • ${account.service_radius_km} km`
                : `🚗 Odbiór do ${account.service_radius_km} km`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
