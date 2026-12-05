import { apiRequest } from "./apiClient";

export const authApi = {
  login(payload) {
    return apiRequest("/api/v1/auth/login", {
      method: "POST",
      body: payload,
    });
  },
  register(payload) {
    return apiRequest("/api/v1/auth/register", {
      method: "POST",
      body: payload,
    });
  },
  logout() {
    return apiRequest("/api/v1/auth/logout", {
      method: "POST",
    });
  },
  getMe() {
    return apiRequest("/api/v1/users/me");
  },
};

export const skillsApi = {
  getMySkills() {
    return apiRequest("/api/v1/users/me/skills");
  },
  updateMySkills(skills) {
    return apiRequest("/api/v1/users/me/skills", {
      method: "PUT",
      body: { skills },
    });
  },
};

export const catalogApi = {
  listItems({ type, q } = {}) {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (q) params.set("q", q);
    const qs = params.toString();
    return apiRequest(qs ? `/api/v1/catalog-items?${qs}` : "/api/v1/catalog-items");
  },
};

export const listingsApi = {
  getFeed() {
    return apiRequest("/api/v1/listings/feed");
  },
  createListing(payload) {
    return apiRequest("/api/v1/listings", {
      method: "POST",
      body: payload,
    });
  },
};

export const matchesApi = {
  listMatches() {
    return apiRequest("/api/v1/matches");
  },
  proposeMatch(listingId, payload) {
    return apiRequest(`/api/v1/matches/${listingId}/propose`, {
      method: "POST",
      body: payload,
    });
  },
};
