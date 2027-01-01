/**
 * What eco tells shoppers about tax, shipping and returns: one wording for
 * every screen, the same as the web store (apps/web/src/utils/storePolicy.js,
 * DESIGN.md gap G6).
 *
 * Amounts come from the server's cart quote (SHIPPING_FLAT_FEE and
 * FREE_SHIPPING_ABOVE in backend/.env). Never hard-code a fee, a free-shipping
 * threshold or a return window in UI copy: the store has no returns-policy
 * setting yet, so no screen promises a return window.
 */
export const TAX_NOTE = 'Inclusive of all taxes';
export const SHIPPING_NOTE = 'Shipping charges are shown at checkout before you pay.';
export const ORDER_STATUS_NOTE = 'Check your order status in My Orders.';
export const RETURNS_NOTE = 'Contact us about returns or exchanges.';
export const RETURNS_DETAIL = 'Include your order number if you’ve already bought the item.';
