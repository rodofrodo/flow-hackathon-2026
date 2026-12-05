import { apiRequest } from "../httpClient.js";
import { unwrapList } from "./helpers.js";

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
