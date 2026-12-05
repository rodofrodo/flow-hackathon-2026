import { handleMockRequest } from "./mockService";

export const IS_MOCK_MODE = import.meta.env.VITE_USE_MOCKS === "true";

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

export async function apiRequest(path, options = {}) {
  if (IS_MOCK_MODE) {
    try {
      return await handleMockRequest(path, options);
    } catch (err) {
      throw new ApiError(err.message || "Błąd mock API.", err.status || 500, err.details || null);
    }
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

  const response = await fetch(path, {
    ...options,
    headers,
    body,
    credentials: "include",
  });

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
