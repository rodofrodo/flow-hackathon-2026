import { ERROR_MESSAGES } from "../config/constants.js";

let inMemoryAccessToken = "";
let activeRefreshPromise = null;

export function getAuthToken() {
  return inMemoryAccessToken;
}

export function setAuthToken(token) {
  inMemoryAccessToken = token || "";
}

export function clearAuthToken() {
  inMemoryAccessToken = "";
}

class ApiError extends Error {
  constructor(message, status = 500, errorCode = "ERR_HTTP_ERROR", details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errorCode = errorCode;
    this.details = details;
  }
}

function formatErrorMessage(status, data) {
  const code = typeof data?.error_code === "string" ? data.error_code : "";
  if (code && ERROR_MESSAGES[code]) {
    if (data?.fields && typeof data.fields === "object") {
      const firstFieldMsg = Object.values(data.fields)[0];
      if (typeof firstFieldMsg === "string" && firstFieldMsg.trim()) {
        return `${ERROR_MESSAGES[code]} (${firstFieldMsg})`;
      }
    }
    return ERROR_MESSAGES[code];
  }
  if (typeof data?.detail === "string" && data.detail.trim()) return data.detail;
  if (typeof data?.message === "string" && data.message.trim()) return data.message;
  if (status === 401) return ERROR_MESSAGES.ERR_AUTH_REQUIRED;
  if (status === 403) return ERROR_MESSAGES.ERR_FORBIDDEN;
  if (status === 404) return ERROR_MESSAGES.ERR_NOT_FOUND;
  if (status >= 500) return "Błąd serwera. Spróbuj ponownie za chwilę.";
  return `Błąd żądania (${status}).`;
}

async function parseResponseBody(response) {
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json().catch(() => null);
  }
  const text = await response.text().catch(() => "");
  return text ? { detail: text } : null;
}

export async function refreshSessionSingleFlight() {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const response = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "include",
      });
      if (!response.ok) {
        clearAuthToken();
        return null;
      }
      const data = await parseResponseBody(response);
      if (data?.access_token) {
        setAuthToken(data.access_token);
        return data;
      }
      clearAuthToken();
      return null;
    } catch {
      clearAuthToken();
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

async function refreshAccessTokenSingleFlight() {
  const data = await refreshSessionSingleFlight();
  return data?.access_token || null;
}

function isAuthEndpoint(path) {
  return (
    path.includes("/auth/login") ||
    path.includes("/auth/register") ||
    path.includes("/auth/refresh")
  );
}

export async function apiRequest(path, options = {}, allowRefreshRetry = true) {
  const headers = {
    Accept: "application/json",
    ...options.headers,
  };

  if (inMemoryAccessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const hasBody = options.body !== undefined && options.body !== null;
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const body =
    hasBody && !isFormData && typeof options.body !== "string"
      ? JSON.stringify(options.body)
      : options.body;

  if (hasBody && !isFormData && !headers["Content-Type"]) {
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
  } catch {
    throw new ApiError("Brak połączenia z serwerem API.", 503, "ERR_NETWORK");
  }

  if (response.status === 401 && allowRefreshRetry && !isAuthEndpoint(path)) {
    const renewedToken = await refreshAccessTokenSingleFlight();
    if (renewedToken) {
      return apiRequest(path, options, false);
    }
  }

  const data = await parseResponseBody(response);

  if (!response.ok) {
    if (response.status === 401 && !path.includes("/auth/login")) {
      clearAuthToken();
    }
    const errCode = typeof data?.error_code === "string" ? data.error_code : "ERR_HTTP_ERROR";
    throw new ApiError(formatErrorMessage(response.status, data), response.status, errCode, data);
  }

  return data;
}
