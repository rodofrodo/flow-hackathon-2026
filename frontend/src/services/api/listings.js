import { apiRequest } from "../httpClient.js";
import { unwrapList } from "./helpers.js";

export const listingsApi = {
  async getFeed() {
    const data = await apiRequest("/api/v1/listings/feed");
    return unwrapList(data, "items");
  },
  async getMyListings() {
    const data = await apiRequest("/api/v1/listings/mine");
    return unwrapList(data, "items");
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
