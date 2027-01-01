import { SELLER, SUPPORT_EMAIL, SUPPORT_IS_PLACEHOLDER, SUPPORT_PHONE } from '@/constants/brand';
import type { OrderDetail } from '@/services/checkout-api';
import { rupeesInWords } from '@/utils/amount-in-words';
import { displayOrderStatus, formatOrderDate, formatOrderMoney, orderPayment, orderShippingLines, orderTaxRate } from '@/utils/order-display';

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

/**
 * The A4 invoice (or, before payment, the order summary): seller and document details,
 * billing and delivery addresses, itemised table, totals, amount in words and payment.
 * Every figure is the order's own. Seller details that aren't set are left off.
 *
 * `headingFont` is Tenor Sans as base64, so the page carries the app's lettering; without
 * it the headings fall back to Helvetica.
 */
export function createOrderInvoiceHtml(order: OrderDetail, headingFont?: string | null) {
  const payment = orderPayment(order);
  const title = payment.hasInvoice ? 'Invoice' : 'Order summary';
  const money = (value: string) => escapeHtml(formatOrderMoney(value, order.currency));
  const lines = (values: (string | null | undefined)[]) =>
    values.filter((line): line is string => Boolean(line)).map((line) => `<div>${escapeHtml(line)}</div>`).join('');
  const detail = (label: string, value: string) =>
    `<tr><th scope="row">${label}</th><td>${escapeHtml(value)}</td></tr>`;
  const amount = (label: string, value: string) =>
    `<tr><th scope="row">${escapeHtml(label)}</th><td>${value}</td></tr>`;

  const discounted = Number(order.discount) > 0;
  const taxRate = orderTaxRate(order);
  const inWords = order.currency === 'INR' ? rupeesInWords(order.total) : null;
  const delivery = orderShippingLines(order);
  const buyer = order.user?.fullName || order.shippingName;
  const contact = [
    SUPPORT_IS_PLACEHOLDER.email ? null : SUPPORT_EMAIL,
    SUPPORT_IS_PLACEHOLDER.phone ? null : SUPPORT_PHONE,
  ].filter((line): line is string => Boolean(line));

  const items = order.items.map((item, index) => `
    <tr>
      <td class="index">${index + 1}</td>
      <td>
        <div class="product">${escapeHtml(item.productName)}</div>
        ${item.variantTitle ? `<div class="meta">${escapeHtml(item.variantTitle)}</div>` : ''}
        ${item.sku ? `<div class="meta">SKU: ${escapeHtml(item.sku)}</div>` : ''}
      </td>
      <td class="number">${escapeHtml(item.quantity)}</td>
      <td class="number">${item.unitPrice == null ? '—' : money(item.unitPrice)}</td>
      <td class="number">${money(item.lineTotal)}</td>
    </tr>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title} ${escapeHtml(order.orderNumber)}</title>
<style>
  ${headingFont ? `@font-face { font-family: 'Tenor Sans'; src: url(data:font/ttf;base64,${headingFont}) format('truetype'); font-display: swap; }` : ''}
  @page { size: A4; margin: 14mm 13mm; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; color: #222; background: #fff; font: 9pt/1.5 Helvetica, Arial, sans-serif; overflow-wrap: anywhere; }
  h1, h2, p { margin: 0; font-weight: 400; }
  .logo, h1, h2, .items th, .grand th, .grand td { font-family: 'Tenor Sans', Helvetica, Arial, sans-serif; }
  table { width: 100%; border-collapse: collapse; }
  th { font-weight: 400; text-align: left; }
  td { font-variant-numeric: tabular-nums; }

  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 20pt; padding-bottom: 14pt; border-bottom: 1pt solid #000; }
  .logo { color: #14142b; font-size: 34pt; line-height: 1; letter-spacing: 1.4pt; }
  .title { text-align: right; }
  h1 { color: #000; font-size: 17pt; line-height: 1.3; letter-spacing: 4pt; text-transform: uppercase; }
  .status { display: inline-block; margin-top: 5pt; padding: 2pt 8pt; border: .8pt solid #000; color: #000; font-size: 7.5pt; letter-spacing: 1pt; text-transform: uppercase; }

  .columns { display: flex; gap: 26pt; padding: 14pt 0; border-bottom: .6pt solid #dedede; break-inside: avoid; page-break-inside: avoid; }
  .columns > section { flex: 1; min-width: 0; }
  h2 { margin-bottom: 5pt; color: #000; font-size: 8pt; letter-spacing: 1.4pt; text-transform: uppercase; }
  .name { color: #000; font-weight: 700; }
  .details th { width: 32%; padding: 1pt 8pt 1pt 0; color: #666; vertical-align: top; }
  .details td { padding: 1pt 0; color: #000; vertical-align: top; }

  .items { margin-top: 18pt; }
  .items thead { display: table-header-group; }
  .items tr { break-inside: avoid; page-break-inside: avoid; }
  .items th { padding: 7pt 8pt; background: #000; color: #fff; font-size: 7.5pt; letter-spacing: .8pt; text-transform: uppercase; white-space: nowrap; }
  .items td { padding: 9pt 8pt; border-bottom: .6pt solid #dedede; vertical-align: top; }
  .items .index { width: 26pt; color: #666; }
  .items .number { text-align: right; white-space: nowrap; }
  .product { color: #000; font-weight: 700; }
  .meta { color: #666; font-size: 8pt; }

  .summary { display: flex; justify-content: space-between; gap: 26pt; margin-top: 14pt; break-inside: avoid; page-break-inside: avoid; }
  .notes { flex: 1; min-width: 0; padding-top: 4pt; }
  .notes section + section { margin-top: 12pt; }
  .totals { width: 48%; flex: none; }
  .totals th { padding: 4pt 8pt; color: #444; }
  .totals td { padding: 4pt 8pt; color: #000; text-align: right; white-space: nowrap; }
  .totals .grand th, .totals .grand td { padding: 9pt 8pt; background: #000; color: #fff; font-size: 11pt; }

  footer { display: flex; justify-content: space-between; gap: 20pt; margin-top: 30pt; padding-top: 9pt; border-top: .6pt solid #dedede; color: #666; font-size: 7.5pt; break-inside: avoid; page-break-inside: avoid; }
  footer div:last-child { text-align: right; }
</style>
</head>
<body>
  <header>
    <p class="logo">eco</p>
    <div class="title">
      <h1>${title}</h1>
      <span class="status">${escapeHtml(payment.status ? displayOrderStatus(payment.status) : 'Payment unavailable')}</span>
    </div>
  </header>

  <div class="columns">
    <section>
      <h2>Sold by</h2>
      <div class="name">${escapeHtml(SELLER.name)}</div>
      ${lines([...SELLER.address, SELLER.gstin && `GSTIN: ${SELLER.gstin}`, SELLER.pan && `PAN: ${SELLER.pan}`, ...contact])}
    </section>
    <section>
      <table class="details" aria-label="${title} details">
        ${detail(payment.hasInvoice ? 'Invoice no.' : 'Order no.', order.orderNumber)}
        ${detail('Order date', formatOrderDate(order.placedAt))}
        ${detail('Order status', displayOrderStatus(order.status))}
      </table>
    </section>
  </div>

  <div class="columns">
    <section>
      <h2>Bill to</h2>
      <div class="name">${escapeHtml(buyer)}</div>
      ${lines([order.user?.email, order.user?.phone || order.shippingPhone])}
    </section>
    <section>
      <h2>Ship to</h2>
      <div class="name">${escapeHtml(order.shippingName)}</div>
      ${lines([...delivery, order.shippingPhone && `Phone: ${order.shippingPhone}`])}
    </section>
  </div>

  <table class="items" aria-label="${title} items">
    <thead>
      <tr><th scope="col">#</th><th scope="col">Description</th><th scope="col" class="number">Qty</th><th scope="col" class="number">Unit price</th><th scope="col" class="number">Amount</th></tr>
    </thead>
    <tbody>${items || '<tr><td colspan="5">Item details unavailable</td></tr>'}</tbody>
  </table>

  <div class="summary">
    <div class="notes">
      ${inWords ? `<section><h2>Amount in words</h2><div>${escapeHtml(inWords)}</div></section>` : ''}
      ${payment.provider || payment.reference ? `<section><h2>Payment</h2>${lines([payment.provider && `${payment.hasInvoice ? 'Paid through' : 'Provider'}: ${payment.provider}`, payment.reference && `Payment ID: ${payment.reference}`])}</section>` : ''}
    </div>
    <table class="totals" aria-label="Totals">
      ${amount('Subtotal', money(order.subtotal))}
      ${discounted ? amount(order.couponCode ? `Discount (${order.couponCode})` : 'Discount', `−${money(order.discount)}`) : ''}
      ${amount('Shipping', money(order.shippingFee))}
      ${Number(order.tax) > 0 ? amount(taxRate ? `Tax (${taxRate}%)` : 'Tax', money(order.tax)) : ''}
      <tr class="grand"><th scope="row">${payment.paid ? 'Total paid' : 'Order total'}</th><td>${money(order.total)}</td></tr>
      ${order.includedTax && Number(order.includedTax) > 0 ? amount('GST included in the total', money(order.includedTax)) : ''}
    </table>
  </div>

  <footer>
    <div>${payment.hasInvoice ? 'This is a computer-generated invoice and does not need a signature.' : 'This is an order summary, not an invoice.'}</div>
    <div>Thank you for shopping with eco</div>
  </footer>
</body>
</html>`;
}
