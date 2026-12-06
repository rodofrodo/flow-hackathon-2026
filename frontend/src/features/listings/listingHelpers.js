import {
  CAPABILITY_CODE_LABELS,
  DEFAULT_LOCATION,
  LISTING_STATUS_META,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
} from "../../config/constants.js";
import { getMediaUrl } from "../../services/api/index.js";
import { formatGroszeToPln } from "../../shared/utils/formatters.js";

export const DEFAULT_FEED_FILTERS = {
  q: "",
  b2bOnly: false,
  listingType: "",
  partCategory: "",
  condition: "",
  settlementMode: "",
  vehicleMakeId: "",
  year: "",
  urgencyMode: "",
  fulfillmentMode: "",
  maxDistanceKm: "",
  excludeMine: false,
  sort: "",
};

const ADVANCED_FILTER_KEYS = [
  "partCategory",
  "condition",
  "settlementMode",
  "vehicleMakeId",
  "year",
  "urgencyMode",
  "fulfillmentMode",
  "maxDistanceKm",
];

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
    return CAPABILITY_CODE_LABELS[code] || code || `Specjalizacja #${want.capability_id}`;
  }

  return want.notes || "Dowolna propozycja";
}

export function getMatchScoreTone(score) {
  if (score >= 75) return "high";
  if (score >= 45) return "mid";
  return "low";
}

export function formatCashDeltaHint(deltaGrosze, payerHint) {
  if (deltaGrosze == null) return "";
  if (deltaGrosze === 0 || payerHint === "NONE") {
    return "Równa wartość — bez dopłaty PLN";
  }
  const formatted = formatGroszeToPln(deltaGrosze);
  if (payerHint === "PROPOSER") {
    return `Szac. dopłata z Twojej strony: ~${formatted}`;
  }
  if (payerHint === "LISTING_AUTHOR") {
    return `Szac. dopłata dla Ciebie: ~${formatted}`;
  }
  return `Szac. różnica wartości: ~${formatted}`;
}

export function countAdvancedFilters(filters = DEFAULT_FEED_FILTERS) {
  return ADVANCED_FILTER_KEYS.reduce(
    (acc, key) => (String(filters[key] || "").trim() ? acc + 1 : acc),
    0,
  );
}

export function hasAnyActiveFilter(filters = DEFAULT_FEED_FILTERS) {
  return Boolean(
    String(filters.q || "").trim() ||
      filters.b2bOnly ||
      filters.listingType ||
      filters.excludeMine ||
      countAdvancedFilters(filters) > 0,
  );
}

export function buildListingsSearchParams(
  filters = DEFAULT_FEED_FILTERS,
  { user = null, page = 1, pageSize = 10 } = {},
) {
  const parsedYear = filters.year ? Number.parseInt(String(filters.year), 10) : NaN;
  const validYear =
    Number.isInteger(parsedYear) && parsedYear >= 1950 && parsedYear <= 2100 ? parsedYear : null;
  const maxDistance = filters.maxDistanceKm ? Number(filters.maxDistanceKm) : null;

  let effectiveSort = filters.sort || (user ? "MATCH" : "NEWEST");
  if (!user && effectiveSort === "MATCH") {
    effectiveSort = "NEWEST";
  }

  const needsCoords = maxDistance !== null || effectiveSort === "DISTANCE";

  return {
    q: String(filters.q || "").trim() || null,
    account_type: filters.b2bOnly ? "BUSINESS" : null,
    listing_type: filters.listingType || null,
    part_category: filters.partCategory || null,
    condition: filters.condition || null,
    settlement_mode: filters.settlementMode || null,
    vehicle_make_id: filters.vehicleMakeId ? Number(filters.vehicleMakeId) : null,
    year: validYear,
    urgency_mode: filters.urgencyMode || null,
    fulfillment_mode: filters.fulfillmentMode || null,
    max_distance_km: maxDistance,
    lat: needsCoords ? (user?.location_lat ?? DEFAULT_LOCATION.lat) : null,
    lng: needsCoords ? (user?.location_lng ?? DEFAULT_LOCATION.lng) : null,
    exclude_mine: user && filters.excludeMine ? true : null,
    sort: effectiveSort,
    page,
    page_size: pageSize,
  };
}
