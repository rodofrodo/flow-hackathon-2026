import { apiRequest } from "../httpClient.js";

export const reputationApi = {
  createReview(proposalId, payload) {
    return apiRequest(`/api/v1/proposals/${proposalId}/reviews`, {
      method: "POST",
      body: payload,
    });
  },
  getUserReviews(userId) {
    return apiRequest(`/api/v1/users/${userId}/reviews`);
  },
  getMyTrust() {
    return apiRequest("/api/v1/users/me/trust");
  },
};
