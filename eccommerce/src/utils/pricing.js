/**
 * Pricing rules shared by every price on the web store (DESIGN.md §8.4).
 * The server and the app use the same rule: backend/src/utils/catalogue.js and
 * eco-mobile/src/constants/pricing.ts.
 */

const toPaise = (amount) => Math.round(Number(amount) * 100);

/**
 * Whole-percent saving from the original price (the MRP), rounded down so a
 * claim is never overstated. Worked in whole paise so 100 -> 71 is exactly
 * 29%, not 28.999…%. Null when there's no original price or the saving is
 * under 1%.
 */
export function discountPercent(price, originalPrice) {
  if (originalPrice == null || originalPrice === "") return null;
  const now = toPaise(price);
  const was = toPaise(originalPrice);
  if (!(now >= 0) || !(was > now)) return null;
  const percent = Math.floor(((was - now) * 100) / was);
  return percent >= 1 ? percent : null;
}

/**
 * "Hot Deal" is earned by a real saving of at least this much. Nobody sets it
 * by hand, so it can't become fake urgency (DESIGN.md §13).
 */
export const HOT_DEAL_MIN_PERCENT = 50;

export const isHotDeal = (percent) => percent != null && percent >= HOT_DEAL_MIN_PERCENT;

/**
 * The variant a product page prices from before a size is chosen: the
 * cheapest of `variants` (pass the ones that can be bought). At that price it
 * prefers one with a real saving, as listing cards do, so the card and the
 * page show the same price block.
 */
export function priceSourceVariant(variants = []) {
  if (!variants.length) return null;
  const lowest = Math.min(...variants.map((v) => Number(v.price)));
  const cheapest = variants.filter((v) => Number(v.price) === lowest);
  return cheapest.find((v) => discountPercent(v.price, v.compareAtPrice)) ?? cheapest[0];
}
