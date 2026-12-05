import { apiRequest } from "../httpClient.js";
import { unwrapList } from "./helpers.js";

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
