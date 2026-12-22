import { apiRequest } from './api-client';

/** The shopper's own details, as `/users/me/profile` returns them. */
export type Profile = {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  avatarUrl: string | null;
};

type Envelope = { success: boolean; data: { user: Profile } };

export const profileApi = {
  async get(): Promise<Profile> {
    return (await apiRequest<Envelope>('/users/me/profile')).data.user;
  },

  /** Only the fields sent are changed. The email can't be changed here: it is the sign-in. */
  async update(changes: { fullName?: string; phone?: string }): Promise<Profile> {
    const result = await apiRequest<Envelope>('/users/me/profile', { method: 'PATCH', body: JSON.stringify(changes) });
    return result.data.user;
  },
};
