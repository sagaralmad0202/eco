import api, { API_BASE_URL } from "./api";

/** Where the live connection is when the server names no other address. */
export function liveAddress() {
  const url = new URL(`${API_BASE_URL}/notifications/live`, window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.href;
}

const data = (request) => request.then((response) => response.data.data);

/**
 * The shopper's own notifications. The server takes the shopper from the
 * session; no call names a user. Contract: apps/backend/docs/NOTIFICATIONS.md.
 */
export const notificationApi = {
  /** @param {{page?: number, limit?: number, status?: string, type?: string, sort?: string}} params */
  list: (params) => data(api.get("/notifications", { params })),
  unreadCount: () => data(api.get("/notifications/unread-count")),
  setRead: (id, isRead) => data(api.patch(`/notifications/${id}/${isRead ? "read" : "unread"}`)),
  markAllRead: () => data(api.patch("/notifications/read-all")),
  remove: (id) => data(api.delete(`/notifications/${id}`)),
  clear: () => data(api.delete("/notifications")),
  getPreferences: () => data(api.get("/notifications/preferences")),
  updatePreferences: (changes) => data(api.patch("/notifications/preferences", changes)),
  /** Works once, for half a minute. */
  liveTicket: () => data(api.post("/notifications/live-ticket")),
};

export default notificationApi;
