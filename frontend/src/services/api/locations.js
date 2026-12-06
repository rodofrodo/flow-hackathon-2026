import { apiRequest } from "../httpClient.js";

export const locationsApi = {
  searchPolishCities(q = "", limit = 10, postalCode = "") {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (postalCode) params.set("postal_code", postalCode);
    params.set("limit", String(limit));
    return apiRequest(`/api/v1/locations/cities?${params.toString()}`);
  },
};
