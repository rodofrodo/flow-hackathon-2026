import {
  CAPABILITY_CODE_LABELS,
  LISTING_STATUS_META,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
} from "../../config/constants.js";
import { getMediaUrl } from "../../services/api/index.js";

export function getAuthorDisplayName(author) {
  if (!author) return "Użytkownik";
  return author.company_name || author.display_name || "Użytkownik";
}

export function getMediaAssetUrl(asset) {
  if (!asset) return "";
  return asset.url || getMediaUrl(asset.id);
}

export function getListingStatusMeta(status) {
  return LISTING_STATUS_META[status] || { label: status, className: "pill-gray" };
}

export function formatVehicleSummary(listing) {
  if (!listing) return "";
  const yearRange =
    listing.year_from || listing.year_to
      ? `${listing.year_from || "?"}–${listing.year_to || "?"}`
      : "";
  return [listing.vehicle_make?.name, listing.model_name, listing.engine_spec, yearRange]
    .filter(Boolean)
    .join(" · ");
}

export function formatWantLabel(want, capabilities = []) {
  if (!want) return "";

  if (want.want_type === "OEM") {
    const oem = want.oem_normalized || want.oem_number || "";
    const condSuffix = want.desired_condition
      ? ` (${PART_CONDITION_LABELS[want.desired_condition] || want.desired_condition})`
      : "";
    return `OEM: ${oem}${condSuffix}`;
  }

  if (want.want_type === "PART_CATEGORY") {
    const catLabel = PART_CATEGORY_LABELS[want.part_category] || want.part_category;
    const condSuffix = want.desired_condition
      ? ` (${PART_CONDITION_LABELS[want.desired_condition] || want.desired_condition})`
      : "";
    return `${catLabel}${condSuffix}`;
  }

  if (want.want_type === "CAPABILITY") {
    const foundCap = capabilities.find((c) => Number(c.id) === Number(want.capability_id));
    const code = want.capability_code || foundCap?.code || "";
    return (
      CAPABILITY_CODE_LABELS[code] ||
      code ||
      `Specjalizacja #${want.capability_id}`
    );
  }

  return want.notes || "Dowolna propozycja";
}
