import { apiRequest } from './api-client';

/** What the account has agreed to, and how deleting it is confirmed. */
export type PrivacySettings = {
  noticeVersion: string;
  /** null for accounts created before consent was recorded. */
  account: { agreedAt: string; noticeVersion: string; isCurrent: boolean } | null;
  marketing: { granted: boolean; updatedAt: string | null };
  ageConfirmedAt: string | null;
  /** Password-only accounts confirm deletion with their password. */
  deletionNeedsPassword: boolean;
};

type Envelope<T> = { success: boolean; message?: string; data: T };

export const privacyApi = {
  async getSettings(): Promise<PrivacySettings> {
    const result = await apiRequest<Envelope<PrivacySettings>>('/users/me/privacy');
    return result.data;
  },

  async setMarketing(marketing: boolean): Promise<PrivacySettings> {
    const result = await apiRequest<Envelope<PrivacySettings>>('/users/me/privacy', {
      method: 'PATCH',
      body: JSON.stringify({ marketing }),
    });
    return result.data;
  },

  /** Everything eco holds about the customer, as one JSON object. */
  async exportData(): Promise<Record<string, unknown>> {
    const result = await apiRequest<Envelope<Record<string, unknown>>>('/users/me/export');
    return result.data;
  },

  async deleteAccount(password?: string): Promise<{ deletedAt: string }> {
    const result = await apiRequest<Envelope<{ deletedAt: string }>>('/users/me', {
      method: 'DELETE',
      body: JSON.stringify({ confirm: 'DELETE', ...(password ? { password } : {}) }),
    });
    return result.data;
  },
};
