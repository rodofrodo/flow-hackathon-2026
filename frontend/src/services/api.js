import { apiRequest, clearAuthToken, setAuthToken } from "./apiClient";

function unwrapList(data, key) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data[key])) return data[key];
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export const authApi = {
  async login(payload) {
    const data = await apiRequest("/api/v1/auth/login", {
      method: "POST",
      body: payload,
    });
    if (data?.access_token) {
      setAuthToken(data.access_token);
    }
    return data;
  },
  async register(payload) {
    const data = await apiRequest("/api/v1/auth/register", {
      method: "POST",
      body: payload,
    });
    if (data?.access_token) {
      setAuthToken(data.access_token);
    }
    return data;
  },
  async logout() {
    try {
      return await apiRequest("/api/v1/auth/logout", {
        method: "POST",
      });
    } finally {
      clearAuthToken();
    }
  },
  getMe() {
    return apiRequest("/api/v1/users/me");
  },
  updateProfile(payload) {
    return apiRequest("/api/v1/users/me", {
      method: "PUT",
      body: payload,
    });
  },
};

export const skillsApi = {
  async getMySkills() {
    const data = await apiRequest("/api/v1/users/me/skills");
    return unwrapList(data, "skills");
  },
  async updateMySkills(skills) {
    const data = await apiRequest("/api/v1/users/me/skills", {
      method: "PUT",
      body: { skills },
    });
    return unwrapList(data, "skills");
  },
};

export const catalogApi = {
  async listItems({ type, q } = {}) {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (q) params.set("q", q);
    const qs = params.toString();
    const data = await apiRequest(qs ? `/api/v1/catalog-items?${qs}` : "/api/v1/catalog-items");
    return unwrapList(data, "items");
  },
};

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

export const matchesApi = {
  async listMatches() {
    const data = await apiRequest("/api/v1/matches");
    return unwrapList(data, "matches");
  },
  async listIncomingMatches() {
    const data = await apiRequest("/api/v1/matches/incoming");
    return unwrapList(data, "matches");
  },
  proposeMatch(listingId, payload) {
    return apiRequest(`/api/v1/matches/${listingId}/propose`, {
      method: "POST",
      body: payload,
    });
  },
  updateMatch(matchId, payload) {
    return apiRequest(`/api/v1/matches/${matchId}`, {
      method: "PUT",
      body: payload,
    });
  },
  sendCandidateMessage(matchId, message) {
    return apiRequest(`/api/v1/matches/${matchId}/message`, {
      method: "POST",
      body: { message },
    });
  },
  withdrawMatch(matchId) {
    return apiRequest(`/api/v1/matches/${matchId}/withdraw`, {
      method: "POST",
    });
  },
  completeMatch(matchId) {
    return apiRequest(`/api/v1/matches/${matchId}/complete`, {
      method: "POST",
    });
  },
  deleteMatch(matchId) {
    return apiRequest(`/api/v1/matches/${matchId}`, {
      method: "DELETE",
    });
  },
  respondToMatch(matchId, payload) {
    return apiRequest(`/api/v1/matches/${matchId}/respond`, {
      method: "POST",
      body: payload,
    });
  },
};
