import { apiRequest } from "../httpClient.js";

export function getMediaUrl(mediaId) {
  return mediaId ? `/api/v1/media/${mediaId}` : "";
}

export const mediaApi = {
  uploadMedia(file, { listingId = null, sortOrder = 0 } = {}) {
    const formData = new FormData();
    formData.append("file", file);
    if (listingId !== null && listingId !== undefined) {
      formData.append("listing_id", String(listingId));
    }
    formData.append("sort_order", String(sortOrder));
    return apiRequest("/api/v1/media/upload", {
      method: "POST",
      body: formData,
    });
  },
  deleteMedia(mediaId) {
    return apiRequest(`/api/v1/media/${mediaId}`, {
      method: "DELETE",
    });
  },
};
