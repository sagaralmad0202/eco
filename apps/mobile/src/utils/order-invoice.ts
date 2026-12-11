import type { OrderDetail } from '@/services/checkout-api';
import { displayOrderStatus, formatOrderDate, formatOrderMoney, orderPayment, orderShippingLines } from '@/utils/order-display';

const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value: string | number) {
  return String(value).replace(/[&<>"']/g, (character) => entities[character]);
}

export function createOrderInvoiceHtml(order: OrderDetail) {
  const payment = orderPayment(order);
  const title = payment.hasInvoice ? 'Invoice' : 'Order summary';
  const money = (value: string) => escapeHtml(formatOrderMoney(value, order.currency));
  const metadata = (label: string, value: string) =>
    `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`;
  const amounts = (label: string, amount: string) =>
    `<div class="amount-row"><span>${escapeHtml(label)}</span><strong>${amount}</strong></div>`;
  const delivery = [order.shippingName, ...orderShippingLines(order)].filter(Boolean);
  const customer = [
    order.user?.fullName || order.shippingName,
    order.user?.email,
    order.shippingPhone,
  ].filter((line): line is string => Boolean(line));
  const address = (lines: string[]) => lines.map((line) => `<div>${escapeHtml(line)}</div>`).join('');
  const items = order.items.map((item) => `
    <tr>
      <td>
        <strong>${escapeHtml(item.productName)}</strong>
        ${item.variantTitle ? `<div class="item-meta">${escapeHtml(item.variantTitle)}</div>` : ''}
        ${item.sku ? `<div class="item-meta">SKU ${escapeHtml(item.sku)}</div>` : ''}
      </td>
      <td class="numeric">${escapeHtml(item.quantity)}</td>
      <td class="numeric">${item.unitPrice == null ? '—' : money(item.unitPrice)}</td>
      <td class="numeric"><strong>${money(item.lineTotal)}</strong></td>
    </tr>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title} · ${escapeHtml(order.orderNumber)}</title>
<style>
  @page { size: A4; margin: 14mm 13mm; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; color: #191a17; font: 9pt/1.48 Arial, Helvetica, sans-serif; overflow-wrap: anywhere; }
  h1, h2, p, dl, dd { margin: 0; }
  header { display: flex; justify-content: space-between; gap: 16pt; align-items: flex-end; border-bottom: 2pt solid #191a17; padding: 0 0 15pt; }
  .wordmark { font-size: 30pt; line-height: 1; letter-spacing: -2pt; font-weight: 800; }
  .title { text-align: right; }
  h1 { font-size: 21pt; line-height: 1.15; letter-spacing: -.6pt; }
  .reference { margin-top: 4pt; color: #565852; font-weight: 600; }
  .metadata { display: flex; flex-wrap: wrap; gap: 8pt 18pt; margin: 14pt 0 19pt; padding: 11pt 13pt; border: .6pt solid #e7e1d8; border-radius: 7pt; background: #f7f0ea; break-inside: avoid; }
  dt, h2 { color: #565852; font-size: 7pt; letter-spacing: .65pt; font-weight: 700; text-transform: uppercase; }
  dd { margin-top: 3pt; font-weight: 700; }
  .addresses { display: flex; gap: 24pt; margin-bottom: 20pt; break-inside: avoid; }
  .addresses section { flex: 1; min-width: 0; }
  .addresses h2 { margin-bottom: 5pt; }
  .addresses h2 + div { font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  th { background: #f2f3ef; color: #464943; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .4pt; text-align: left; }
  th, td { padding: 8pt 7pt; border-bottom: .6pt solid #e4e5df; vertical-align: top; }
  .numeric { text-align: right; white-space: nowrap; }
  .item-meta { color: #5c5e57; font-size: 8pt; margin-top: 1pt; }
  .totals { width: 54%; margin: 14pt 0 0 auto; break-inside: avoid; page-break-inside: avoid; }
  .amount-row, .total { display: flex; justify-content: space-between; gap: 10pt; padding: 4pt 0; }
  .amount-row strong, .total strong { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .total { margin-top: 5pt; padding: 8pt 9pt; border-top: 1pt solid #191a17; border-bottom: 1pt solid #191a17; background: #f2f3ef; font-size: 11pt; font-weight: 700; }
  footer { color: #565852; font-size: 7.5pt; margin-top: 23pt; border-top: .6pt solid #e4e5df; padding-top: 8pt; break-inside: avoid; }
</style>
</head>
<body>
  <header>
    <p class="wordmark">eco.</p>
    <div class="title">
      <h1>${title}</h1>
      <p class="reference">${escapeHtml(order.orderNumber)}</p>
    </div>
  </header>

  <dl class="metadata">
    ${metadata('Order date', formatOrderDate(order.placedAt))}
    ${!payment.hasInvoice ? metadata('Order status', displayOrderStatus(order.status)) : ''}
    ${metadata('Payment status', payment.status ? displayOrderStatus(payment.status) : 'Unavailable')}
    ${payment.provider ? metadata('Payment provider', payment.provider) : ''}
    ${payment.reference ? metadata('Payment reference', payment.reference) : ''}
  </dl>

  <div class="addresses">
    <section><h2>Customer</h2>${address(customer)}</section>
    <section><h2>Ship to</h2>${address(delivery)}</section>
  </div>

  <table aria-label="Invoice items">
    <thead>
      <tr><th scope="col">Item description</th><th scope="col" class="numeric">Qty</th><th scope="col" class="numeric">Unit price</th><th scope="col" class="numeric">Amount</th></tr>
    </thead>
    <tbody>${items || '<tr><td colspan="4">Item details unavailable</td></tr>'}</tbody>
  </table>

  <section class="totals" aria-label="Order totals">
    ${amounts('Subtotal', money(order.subtotal))}
    ${Number(order.discount) > 0 ? amounts(order.couponCode ? `Discount (${order.couponCode})` : 'Discount', `−${money(order.discount)}`) : ''}
    ${amounts('Shipping', money(order.shippingFee))}
    ${amounts('Tax', money(order.tax))}
    <div class="total"><span>${payment.paid ? 'Total paid' : 'Order total'}</span><strong>${money(order.total)}</strong></div>
  </section>

  <footer>Generated from your eco order record · ${escapeHtml(order.orderNumber)}</footer>
</body>
</html>`;
}
