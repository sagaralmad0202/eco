import { apiRequest } from './api-client';

export type ContactMessage = { fullName: string; email: string; message: string };

export const contactApi = {
  /** Stores a message for the shop. Works signed in or not. */
  async send(message: ContactMessage): Promise<void> {
    await apiRequest('/contact', { method: 'POST', body: JSON.stringify(message) });
  },
};
