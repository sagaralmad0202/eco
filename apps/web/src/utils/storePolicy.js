/**
 * What eco tells shoppers about tax, shipping and returns: one wording for
 * every screen, matching the product page (DESIGN.md §9.2, gap G6).
 *
 * The amounts come from the server. SHIPPING_FLAT_FEE and FREE_SHIPPING_ABOVE
 * in backend/.env feed every cart quote, and the bag and checkout show those
 * numbers. Never hard-code a fee, a free-shipping threshold or a return window
 * in UI copy. The store has no returns-policy setting yet, so no screen
 * promises a return window. Keep in step with
 * apps/mobile/src/constants/store-policy.ts.
 */
export const TAX_NOTE = "Inclusive of all taxes";
export const SHIPPING_NOTE = "Shipping charges are shown at checkout before you pay.";
export const ORDER_STATUS_NOTE = "Check your order status in My Orders.";
export const RETURNS_NOTE = "Contact us about returns or exchanges.";
