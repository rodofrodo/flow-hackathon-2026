import { apiRequest } from "../httpClient.js";

export const proposalsApi = {
  createProposal(listingId, payload) {
    return apiRequest(`/api/v1/listings/${listingId}/proposals`, {
      method: "POST",
      body: payload,
    });
  },
  getSentProposals() {
    return apiRequest("/api/v1/proposals/sent");
  },
  getIncomingProposals() {
    return apiRequest("/api/v1/proposals/incoming");
  },
  getProposal(proposalId) {
    return apiRequest(`/api/v1/proposals/${proposalId}`);
  },
  updateProposal(proposalId, payload) {
    return apiRequest(`/api/v1/proposals/${proposalId}`, {
      method: "PATCH",
      body: payload,
    });
  },
  postMessage(proposalId, body) {
    return apiRequest(`/api/v1/proposals/${proposalId}/messages`, {
      method: "POST",
      body: { body },
    });
  },
  respondProposal(proposalId, action, reason = "") {
    return apiRequest(`/api/v1/proposals/${proposalId}/respond`, {
      method: "POST",
      body: { action, reason },
    });
  },
  confirmCompletion(proposalId) {
    return apiRequest(`/api/v1/proposals/${proposalId}/confirm-completion`, {
      method: "POST",
    });
  },
};
