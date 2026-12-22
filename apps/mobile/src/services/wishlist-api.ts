import { apiRequest } from './api-client';

/** A saved product as the server sends it: its id is only inside `product`. */
type ServerEntry = {
  id: string;
  addedAt: string;
  product: {
    id: string;
    name: string;
    slug: string;
    brand?: string | null;
    image?: string | null;
    priceFrom?: string | null;
    compareAtPrice?: string | null;
    inStock?: boolean;
    available?: boolean;
  };
};

export type WishlistItem = ServerEntry & { productId: string };

export const wishlistApi = {
  /** Everything in the shopper's wishlist, most recently saved first. */
  async list(): Promise<{ data: WishlistItem[] }> {
    const res = await apiRequest<{ data?: ServerEntry[] }>('/wishlist', { method: 'GET' });
    return { data: (res.data ?? []).map((entry) => ({ ...entry, productId: entry.product.id })) };
  },

  /** Saves the product, or removes it if it was already saved; `saved` says which happened. */
  async toggle(productId: string): Promise<{ saved: boolean }> {
    const { saved } = await apiRequest<{ saved: boolean }>('/wishlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    });
    return { saved };
  },
};
