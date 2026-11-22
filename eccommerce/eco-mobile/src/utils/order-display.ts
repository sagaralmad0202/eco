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

export function displayOrderStatus(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}
