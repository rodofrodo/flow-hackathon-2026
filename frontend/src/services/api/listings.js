import { apiRequest } from "../httpClient.js";

function buildQuery(params = {}) {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === "") continue;
    sp.set(key, String(val));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const listingsApi = {
  getVehicleMakes() {
    return apiRequest("/api/v1/vehicle-makes");
  },
  listListings(params = {}) {
    return apiRequest(`/api/v1/listings${buildQuery(params)}`);
  },
  getMyListings(status = null) {
    return apiRequest(`/api/v1/listings/mine${buildQuery({ status })}`);
  },
  getListing(listingId) {
    return apiRequest(`/api/v1/listings/${listingId}`);
  },
  createListing(payload) {
    return apiRequest("/api/v1/listings", {
      method: "POST",
      body: payload,
    });
  },
  updateListing(listingId, payload) {
    return apiRequest(`/api/v1/listings/${listingId}`, {
      method: "PUT",
      body: payload,
    });
  },
  deleteListing(listingId) {
    return apiRequest(`/api/v1/listings/${listingId}`, {
      method: "DELETE",
    });
  },
};
