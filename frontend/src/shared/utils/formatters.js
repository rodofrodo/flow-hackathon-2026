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

export function formatGroszeToPln(grosze) {
  const value = Number(grosze);
  if (!Number.isFinite(value)) return "0,00 zł";
  return `${(value / 100).toFixed(2).replace(".", ",")} zł`;
}

export function plnToGrosze(plnValue) {
  if (plnValue === null || plnValue === undefined) return null;
  const normalized = String(plnValue).trim().replace(/\s+/g, "").replace(",", ".");
  if (!normalized || !/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

export function groszeToPlnInput(grosze) {
  if (grosze === null || grosze === undefined) return "";
  const num = Number(grosze);
  if (!Number.isFinite(num)) return "";
  const pln = num / 100;
  return Number.isInteger(pln) ? String(pln) : pln.toFixed(2).replace(".", ",");
}

export function normalizeOemInput(raw) {
  if (!raw) return "";
  return String(raw)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (lat1 === null || lat1 === undefined || lng1 === null || lng1 === undefined) return null;
  if (lat2 === null || lat2 === undefined || lng2 === null || lng2 === undefined) return null;
  const nLat1 = Number(lat1);
  const nLng1 = Number(lng1);
  const nLat2 = Number(lat2);
  const nLng2 = Number(lng2);
  if (
    !Number.isFinite(nLat1) ||
    !Number.isFinite(nLng1) ||
    !Number.isFinite(nLat2) ||
    !Number.isFinite(nLng2)
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const rEarthKm = 6371.0;
  const dLat = toRad(nLat2 - nLat1);
  const dLng = toRad(nLng2 - nLng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(nLat1)) * Math.cos(toRad(nLat2)) * Math.sin(dLng / 2) ** 2;
  const clampedA = Math.min(1, Math.max(0, a));
  return Number((2 * rEarthKm * Math.asin(Math.sqrt(clampedA))).toFixed(2));
}
