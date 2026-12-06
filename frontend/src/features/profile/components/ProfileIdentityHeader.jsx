import { ACCOUNT_TYPE_SHORT_LABELS } from "../../../config/constants.js";
import { getMediaUrl } from "../../../services/api/index.js";
import { Avatar } from "../../../shared/ui/index.js";
import VerifiedBadge from "./VerifiedBadge.jsx";

export default function ProfileIdentityHeader({
  account,
  avatarMediaId = account?.avatar_media_id,
  showHeading = true,
}) {
  if (!account) return null;
  const titleName = account.company_name || account.display_name;

  return (
    <div className="profile-identity">
      <Avatar src={getMediaUrl(avatarMediaId)} name={titleName} size="lg" />

      <div className="min-w-0">
        {showHeading && (
          <div className="profile-name-row">
            <h2 className="profile-name-lg">{titleName}</h2>
            <VerifiedBadge verificationStatus={account.verification_status} />
          </div>
        )}

        <div className="profile-badges-row">
          <span className="pill-badge pill-blue">
            {ACCOUNT_TYPE_SHORT_LABELS[account.account_type] || account.account_type}
          </span>
          {!showHeading && <VerifiedBadge verificationStatus={account.verification_status} />}
          {account.account_type === "BUSINESS" && account.nip && (
            <span className="pill-badge pill-gray">NIP {account.nip}</span>
          )}
        </div>
      </div>
    </div>
  );
}
