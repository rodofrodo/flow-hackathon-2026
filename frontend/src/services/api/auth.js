import {
  apiRequest,
  clearAuthToken,
  refreshSessionSingleFlight,
  setAuthToken,
} from "../httpClient.js";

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
  async refresh() {
    return refreshSessionSingleFlight();
  },
  async logout() {
    try {
      return await apiRequest(
        "/api/v1/auth/logout",
        {
          method: "POST",
        },
        false,
      );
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
  listCapabilities(category = null) {
    const suffix = category ? `?category=${encodeURIComponent(category)}` : "";
    return apiRequest(`/api/v1/capabilities${suffix}`);
  },
  getMyCapabilities() {
    return apiRequest("/api/v1/users/me/capabilities");
  },
  updateMyCapabilities(payload) {
    return apiRequest("/api/v1/users/me/capabilities", {
      method: "PUT",
      body: payload,
    });
  },
  listMyVehicles() {
    return apiRequest("/api/v1/users/me/vehicles");
  },
  createMyVehicle(payload) {
    return apiRequest("/api/v1/users/me/vehicles", {
      method: "POST",
      body: payload,
    });
  },
  updateMyVehicle(vehicleId, payload) {
    return apiRequest(`/api/v1/users/me/vehicles/${vehicleId}`, {
      method: "PUT",
      body: payload,
    });
  },
  deleteMyVehicle(vehicleId) {
    return apiRequest(`/api/v1/users/me/vehicles/${vehicleId}`, {
      method: "DELETE",
    });
  },
  getPublicUser(userId) {
    return apiRequest(`/api/v1/users/${userId}`);
  },
};
