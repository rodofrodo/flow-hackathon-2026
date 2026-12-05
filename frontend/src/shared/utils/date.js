export function toLocalDateTimeInput(isoString, fallbackOffsetHours = 2) {
  const fallback = new Date(Date.now() + fallbackOffsetHours * 3600_000);
  const date = isoString ? new Date(isoString) : fallback;
  const resolved = Number.isNaN(date.getTime()) ? fallback : date;
  const offsetMs = resolved.getTimezoneOffset() * 60_000;
  return new Date(resolved.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function getDefaultStrictRange() {
  return {
    from: toLocalDateTimeInput(null, 2),
    until: toLocalDateTimeInput(null, 5),
  };
}

export function validateStrictWindow(
  availabilityMode,
  availableFrom,
  availableUntil,
  referenceNow = Date.now(),
) {
  if (availabilityMode !== "STRICT") {
    return {
      valid: true,
      message: { type: "ok", text: "✓ Elastyczny termin" },
    };
  }

  const fromDate = availableFrom ? new Date(availableFrom) : null;
  const untilDate = availableUntil ? new Date(availableUntil) : null;

  if (
    !fromDate ||
    !untilDate ||
    Number.isNaN(fromDate.getTime()) ||
    Number.isNaN(untilDate.getTime())
  ) {
    return {
      valid: false,
      message: { type: "warn", text: "Podaj początek oraz koniec okna czasowego" },
    };
  }

  if (fromDate.getTime() < referenceNow - 60_000) {
    return {
      valid: false,
      message: { type: "error", text: "✕ Początek okna nie może być z przeszłości" },
    };
  }

  if (untilDate.getTime() <= fromDate.getTime()) {
    return {
      valid: false,
      message: { type: "error", text: "✕ Koniec okna musi być późniejszy niż jego początek" },
    };
  }

  return {
    valid: true,
    message: { type: "ok", text: "✓ Okno czasowe poprawne" },
  };
}
