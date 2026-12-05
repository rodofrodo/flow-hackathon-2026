import { handleMockRequest } from "./mockService";

const ENV_USE_MOCKS = import.meta.env.VITE_USE_MOCKS;

export const IS_MOCK_MODE = ENV_USE_MOCKS === "true";

const FALLBACK_STATUSES = new Set([404, 502, 503, 504]);

let currentApiMode =
  ENV_USE_MOCKS === "true" ? "mock" : ENV_USE_MOCKS === "false" ? "live" : "live";
let fallbackWarned = false;

export function getApiMode() {
  return currentApiMode;
}

export function isMockActive() {
  return currentApiMode !== "live";
}

export class ApiError extends Error {
  constructor(message, status = 500, details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

function formatErrorMessage(status, data) {
  if (status === 422 && Array.isArray(data?.detail)) {
    return data.detail
      .map((entry) => {
        const field = Array.isArray(entry.loc) ? entry.loc[entry.loc.length - 1] : "";
        return field ? `${field}: ${entry.msg}` : entry.msg;
      })
      .join("; ");
  }
  if (typeof data?.detail === "string") return data.detail;
  if (typeof data?.message === "string") return data.message;
  if (status === 401) return "Wymagane logowanie lub sesja wygasła.";
  if (status === 403) return "Brak uprawnień do wykonania tej operacji.";
  if (status === 404) return "Nie znaleziono żądanego zasobu.";
  if (status >= 500) return "Błąd serwera. Spróbuj ponownie za chwilę.";
  return `Błąd żądania (${status}).`;
}

async function runMock(path, options) {
  try {
    return await handleMockRequest(path, options);
  } catch (err) {
    throw new ApiError(err.message || "Błąd mock API.", err.status || 500, err.details || null);
  }
}

function shouldFallbackToMock(status, err) {
  if (ENV_USE_MOCKS === "false" || ENV_USE_MOCKS === "true") {
    return false;
  }
  if (typeof status === "number" && FALLBACK_STATUSES.has(status)) {
    return true;
  }
  if (err && err.name === "TypeError") {
    return true;
  }
  return false;
}

export async function apiRequest(path, options = {}) {
  if (ENV_USE_MOCKS === "true" || currentApiMode === "fallback-mock") {
    return runMock(path, options);
  }

  const headers = {
    Accept: "application/json",
    ...options.headers,
  };

  const hasBody = options.body !== undefined && options.body !== null;
  const body =
    hasBody && typeof options.body !== "string" ? JSON.stringify(options.body) : options.body;

  if (hasBody && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers,
      body,
      credentials: "include",
    });
  } catch (networkErr) {
    if (shouldFallbackToMock(null, networkErr)) {
      currentApiMode = "fallback-mock";
      if (!fallbackWarned) {
        fallbackWarned = true;
        console.warn("Backend niedostępny — przełączono automatycznie w tryb demo (mock API).");
      }
      return runMock(path, options);
    }
    throw new ApiError("Brak połączenia z serwerem API.", 503);
  }

  if (shouldFallbackToMock(response.status)) {
    currentApiMode = "fallback-mock";
    if (!fallbackWarned) {
      fallbackWarned = true;
      console.warn(
        `Endpoint ${path} zwrócił HTTP ${response.status} — przełączono automatycznie w tryb demo (mock API).`,
      );
    }
    return runMock(path, options);
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get("content-type") || "";
  let data = null;
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => "");
    data = text ? { message: text } : null;
  }

  if (!response.ok) {
    throw new ApiError(formatErrorMessage(response.status, data), response.status, data);
  }

  return data;
}
