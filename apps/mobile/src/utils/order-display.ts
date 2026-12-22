import type { OrderDetail } from '@/services/checkout-api';

export function formatOrderDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

export function formatOrderMoney(value: string, currency: string) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: /^[A-Z]{3}$/.test(currency) ? currency : 'INR',
  }).format(Number(value));
}

export function orderShippingLines(order: OrderDetail) {
  return [
    order.shippingLine1,
    order.shippingLine2,
    [order.shippingCity, order.shippingState, order.shippingPostalCode].filter(Boolean).join(', '),
    order.shippingCountry === 'IN' ? 'India' : order.shippingCountry,
  ].filter((line): line is string => Boolean(line));
}

export function orderPayment(order: OrderDetail) {
  const payment = order.payments?.find((entry) => entry.status === 'PAID') ?? order.payments?.[0];
  const status = order.paymentStatus ?? payment?.status;
  return {
    provider: payment?.provider?.toLowerCase() === 'razorpay' ? 'Razorpay' : payment?.provider,
    reference: payment?.providerPaymentId,
    status,
    paid: status === 'PAID',
    hasInvoice: status === 'PAID' || status === 'REFUNDED',
  };
}

/**
 * The tax percentage the order was charged, worked back from its own figures (tax is charged
 * on the goods after discount). Null when there was none or the figures don't give a clean rate.
 */
export function orderTaxRate(order: OrderDetail): number | null {
  const goods = Number(order.subtotal) - Number(order.discount);
  const tax = Number(order.tax);
  if (!(goods > 0) || !(tax > 0)) return null;
  const rate = Math.round((tax / goods) * 1000) / 10;
  return Math.abs((goods * rate) / 100 - tax) <= 0.011 ? rate : null;
}

export function displayOrderStatus(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

const ORDER_STATUS_BADGES: Record<string, { tone: 'success' | 'info' | 'warning' | 'danger'; label: string }> = {
  DELIVERED: { tone: 'success', label: 'Delivered' },
  PAID: { tone: 'success', label: 'Paid' },
  SHIPPED: { tone: 'info', label: 'On its way' },
  PROCESSING: { tone: 'info', label: 'Preparing' },
  CONFIRMED: { tone: 'info', label: 'Confirmed' },
  PENDING: { tone: 'warning', label: 'Payment pending' },
  CANCELLED: { tone: 'danger', label: 'Cancelled' },
};

/** Semantic tone + shopper-facing label for an order status (unknown → pending). */
export function orderStatusBadge(status?: string) {
  return ORDER_STATUS_BADGES[status?.toUpperCase() ?? ''] ?? ORDER_STATUS_BADGES.PENDING;
}
