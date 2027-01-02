import { apiRequest } from './api-client';
import { API_BASE_URL } from './auth-api';

/** One notification, as the server sends it. Contract: apps/backend/docs/NOTIFICATIONS.md. */
export type AppNotification = {
  id: string;
  event: string;
  type: string;
  category: string;
  /** Which app it belongs to; null is both. */
  app: 'shop' | 'admin' | null;
  title: string;
  message: string;
  /** A path in the web shop; `linkOf` turns it into a screen here. */
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
};

export type NotificationChannel = 'inApp' | 'email';

export type NotificationPreferences = {
  inApp: boolean;
  email: boolean;
  /** Without a confirmed address no email is sent, whatever is switched on. */
  emailVerified: boolean;
  categories: { id: string; label: string; hint: string; locked: boolean; inApp: boolean; email: boolean }[];
};

export type PreferenceChanges = {
  inApp?: boolean;
  email?: boolean;
  categories?: { id: string; inApp?: boolean; email?: boolean }[];
};

type NotificationPage = {
  items: AppNotification[];
  unread: number;
  pagination: { page: number; totalPages: number; total: number };
};

// An admin who also shops reads about the shop's work in the admin, not here.
const APP = 'shop';

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const result = await apiRequest<{ data: T }>(`/notifications${path}${path.includes('?') ? '&' : '?'}app=${APP}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return result.data;
}

/** The shopper's own notifications. The server takes the shopper from the session; no call names a user. */
export const notificationsApi = {
  list: (page: number, unreadOnly: boolean) => call<NotificationPage>(`?page=${page}&limit=20&status=${unreadOnly ? 'unread' : 'all'}`),
  unreadCount: () => call<{ unread: number }>('/unread-count'),
  setRead: (id: string, isRead: boolean) => call<{ unread: number }>(`/${id}/${isRead ? 'read' : 'unread'}`, 'PATCH'),
  markAllRead: () => call<{ unread: number }>('/read-all', 'PATCH'),
  remove: (id: string) => call<{ unread: number }>(`/${id}`, 'DELETE'),
  clear: () => call<{ unread: number }>('', 'DELETE'),
  getPreferences: () => call<NotificationPreferences>('/preferences'),
  updatePreferences: (changes: PreferenceChanges) => call<NotificationPreferences>('/preferences', 'PATCH', changes),
  /** Works once, for half a minute. */
  liveTicket: () => call<{ ticket: string; url: string | null }>('/live-ticket', 'POST'),
};

/** Where the live connection is when the server names no other address. */
export const LIVE_ADDRESS = `${API_BASE_URL.replace(/^http/, 'ws')}/notifications/live`;
