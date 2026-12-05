import { SKILL_WEIGHT_ALPHA } from "../../config/constants.js";

export function getInitials(name, username) {
  const source = (name || username || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function formatDateTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function calculateSkillPoints(baseMarketPoints, proficiencyLevel) {
  const base = Number(baseMarketPoints) || 50;
  const level = Number(proficiencyLevel) || 1;
  return Math.round(base * level * SKILL_WEIGHT_ALPHA);
}

export function estimateSkillsBonus(skills, catalogItems = []) {
  const catalogMap = new Map(
    (Array.isArray(catalogItems) ? catalogItems : []).map((item) => [Number(item.id), item]),
  );
  return (Array.isArray(skills) ? skills : []).reduce((sum, skill) => {
    if (skill.is_active === false) return sum;
    const cat = catalogMap.get(Number(skill.catalog_item_id));
    const base = cat?.base_market_points || skill.base_market_points || 50;
    const lvl = Number(skill.proficiency_level) || 1;
    return sum + calculateSkillPoints(base, lvl);
  }, 0);
}

export function mapListingItemsToSelector(items) {
  return (Array.isArray(items) ? items : []).map((item) => {
    let parsedQty = Number(item.quantity_value);
    let parsedUnit = item.unit || "";

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      const match = String(item.quantity || "")
        .trim()
        .match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
      if (match) {
        parsedQty = Math.max(1, Math.round(Number(match[1].replace(",", ".")) || 1));
        if (!parsedUnit && match[2]) {
          parsedUnit = match[2].trim();
        }
      } else {
        parsedQty = 1;
      }
    }

    return {
      catalog_item_id: Number(item.id ?? item.catalog_item_id),
      name: item.name,
      type: item.type || "PRODUCT",
      unit: parsedUnit || "szt.",
      quantity: parsedQty,
      weight: Number(item.weight) || 1.0,
    };
  });
}

export function mapOfferedItemsToSelector(items) {
  return (Array.isArray(items) ? items : []).map((item) => ({
    catalog_item_id: Number(item.catalog_item_id ?? item.id),
    name: item.name,
    type: item.type || "PRODUCT",
    unit: item.unit || "szt.",
    quantity: Math.max(1, Number(item.quantity) || 1),
    weight: 1.0,
  }));
}

export function buildListingItemsPayload(offeringItems, wantingItems) {
  const mapEntries = (items, direction) =>
    (Array.isArray(items) ? items : []).map((item) => ({
      catalog_item_id: item.catalog_item_id,
      direction,
      quantity: item.quantity,
      unit: item.unit,
      weight: item.weight ?? 1.0,
    }));

  return [...mapEntries(offeringItems, "OFFERING"), ...mapEntries(wantingItems, "WANTING")];
}
