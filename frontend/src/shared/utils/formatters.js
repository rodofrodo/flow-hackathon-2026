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
