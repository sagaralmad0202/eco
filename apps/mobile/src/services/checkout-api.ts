import { apiRequest } from './api-client';

export interface ShippingAddress {
  id: string;
  type: 'SHIPPING' | 'BILLING';
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface CheckoutOrder {
  id: string;
  orderNumber: string;
  total: string;
  currency: string;
  status: string;
  /** Until when an unpaid order is kept. */
  expiresAt?: string | null;
}

export interface OrderHistoryItem extends CheckoutOrder {
  subtotal: string;
  discount: string;
  shippingFee: string;
  /** Added to the prices. Only on orders from before January 2027, otherwise "0.00". */
  tax: string;
  /** The GST inside the prices. Missing on an older server. */
  includedTax?: string;
  placedAt: string;
  paymentStatus?: string | null;
  /** When it is expected, as "YYYY-MM-DD" days. Null once delivered or cancelled, missing on an older server. */
  delivery?: { from: string; to: string; late: boolean } | null;
  items: Array<{
    id: string;
    productName: string;
    variantTitle?: string;
    sku?: string;
    quantity: number;
    unitPrice?: string;
    lineTotal: string;
    imageUrl?: string | null;
  }>;
}

export interface OrderDetail extends OrderHistoryItem {
  shippingName: string;
  shippingPhone: string;
  shippingLine1: string;
  shippingLine2?: string | null;
  shippingCity: string;
  shippingState: string;
  shippingPostalCode: string;
  shippingCountry: string;
  couponCode?: string | null;
  user?: { email?: string | null; fullName?: string | null; phone?: string | null } | null;
  payments?: Array<{
    provider?: string | null;
    providerPaymentId?: string | null;
    status?: string | null;
  }>;
}

export interface RazorpayOrder {
  orderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  amount: number;
  displayAmount: string;
  currency: string;
  keyId: string;
  reconciled?: boolean;
  confirmed?: boolean;
  order?: CheckoutOrder;
}

export interface PaymentVerification {
  confirmed: boolean;
  stockFailure?: boolean;
  refundRequired?: boolean;
  order?: CheckoutOrder;
}

function makeIdempotencyKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** A card saved at Razorpay. eco only ever sees these display fields; never the card number or CVV. */
export interface SavedCard {
  id: string;
  /** Name on the card, when Razorpay returns it. */
  name?: string | null;
  network: string | null;
  type: string | null;
  issuer: string | null;
  last4: string | null;
  expiryMonth: number | null;
  expiryYear: number | null;
}

/** A ₹1 Razorpay order that saves a new card; eco refunds it once it is confirmed. */
export interface CardVerification {
  keyId: string;
  customerId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  email: string | null;
  contact: string | null;
}

export const checkoutApi = {
  async startCardVerification(): Promise<{ success: boolean; data: CardVerification }> {
    return apiRequest('/payments/saved-cards/verification', { method: 'POST' });
  },

  /** Only Razorpay's ids are sent: never pass card details here (the server rejects them). */
  async confirmCardVerification(payload: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }): Promise<{ success: boolean; data: { card: SavedCard | null; refunded: boolean } }> {
    return apiRequest('/payments/saved-cards/verification/confirm', { method: 'POST', body: JSON.stringify(payload) });
  },

  /** The user's Razorpay customer, so Razorpay can offer to save the card and show saved ones. */
  async getPaymentCustomer(): Promise<{ success: boolean; data: { customerId: string } }> {
    return apiRequest('/payments/saved-cards/customer', { method: 'POST' });
  },

  async listSavedCards(): Promise<{ success: boolean; data: SavedCard[] }> {
    return apiRequest('/payments/saved-cards');
  },

  async removeSavedCard(id: string): Promise<{ success: boolean }> {
    return apiRequest(`/payments/saved-cards/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async listAddresses(): Promise<{ success: boolean; data: ShippingAddress[] }> {
    return apiRequest('/addresses');
  },

  async listOrders(): Promise<{ success: boolean; items: OrderHistoryItem[] }> {
    return apiRequest<{ success: boolean; items: OrderHistoryItem[] }>(
      '/orders/history?page=1&limit=50',
    );
  },

  async getOrder(orderId: string): Promise<{ success: boolean; data: OrderDetail }> {
    return apiRequest<{ success: boolean; data: OrderDetail }>(`/orders/${encodeURIComponent(orderId)}`);
  },

  async createAddress(payload: Omit<ShippingAddress, 'id' | 'isDefault'> & { isDefault?: boolean }): Promise<{ success: boolean; data: ShippingAddress }> {
    return apiRequest('/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateAddress(id: string, payload: Omit<ShippingAddress, 'id'>): Promise<{ success: boolean; data: ShippingAddress }> {
    return apiRequest(`/addresses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async removeAddress(id: string): Promise<void> {
    await apiRequest(`/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  /** The face picked after paying: 1 unhappy, 2 happy, 3 love it. */
  async rateOrder(orderId: string, rating: number): Promise<{ success: boolean }> {
    return apiRequest(`/orders/${encodeURIComponent(orderId)}/rating`, {
      method: 'PUT',
      body: JSON.stringify({ rating }),
    });
  },

  async createOrder(addressId: string, idempotencyKey: string, couponCode?: string): Promise<{ success: boolean; data: CheckoutOrder }> {
    return apiRequest('/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ addressId, ...(couponCode ? { couponCode } : {}) }),
    });
  },

  /** Gives up an order that was not paid. The server answers 409 when it was paid after all. */
  async cancelUnpaidOrder(orderId: string): Promise<void> {
    await apiRequest(`/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ unpaidOnly: true }),
    });
  },

  async createPaymentOrder(orderId: string): Promise<{ success: boolean; data: RazorpayOrder }> {
    return apiRequest('/payments/razorpay/create-order', {
      method: 'POST',
      // The service itself reuses the order's active payment attempt. A fresh
      // key lets it reconcile a capture after a previous client timeout.
      headers: { 'Idempotency-Key': makeIdempotencyKey(`rzp-${orderId.slice(0, 8)}`) },
      body: JSON.stringify({ orderId }),
    });
  },

  async verifyPayment(payload: {
    orderId: string;
    razorpayPaymentId: string;
    razorpayOrderId: string;
    razorpaySignature: string;
  }): Promise<{ success: boolean; data: PaymentVerification }> {
    return apiRequest('/payments/razorpay/verify', {
      method: 'POST',
      // Re-run server verification on retry rather than replaying a stale 202.
      headers: { 'Idempotency-Key': makeIdempotencyKey(`vfy-${payload.razorpayPaymentId.slice(-8)}`) },
      body: JSON.stringify(payload),
    });
  },
};
