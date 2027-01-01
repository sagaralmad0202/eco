const prisma = require("../lib/prisma");
const ApiError = require("../utils/ApiError");
const { ZERO, calculateDiscount, toDecimal, toMoneyString } = require("../utils/money");

/**
 * The best coupon the store applies by itself ("₹250 off applied for you").
 *
 * Only coupons marked autoApply are considered, with the same rules a typed
 * code meets in order.service: active, inside its dates, uses left, and the
 * goods subtotal at or above its minimum. The largest discount wins; equal
 * discounts fall back to the code so the choice never flips between calls.
 *
 * Returns { coupon, discount } with discount as a Decimal, or null.
 * Pass the transaction client as `db` when the result decides a charge.
 */
async function bestAutoOffer(subtotal, { now = new Date(), db = prisma } = {}) {
  const base = toDecimal(subtotal);
  if (base.lessThanOrEqualTo(ZERO)) return null;

  const coupons = await db.coupon.findMany({
    where: {
      isActive: true,
      autoApply: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        { OR: [{ minOrderTotal: null }, { minOrderTotal: { lte: base } }] },
      ],
    },
  });

  let best = null;
  for (const coupon of coupons) {
    // Prisma cannot compare two columns in a where clause.
    if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) continue;

    const discount = calculateDiscount({
      subtotal: base,
      discountType: coupon.discountType,
      value: coupon.value,
      maxDiscount: coupon.maxDiscount,
    });
    if (discount.lessThanOrEqualTo(ZERO)) continue;

    if (
      !best ||
      discount.greaterThan(best.discount) ||
      (discount.equals(best.discount) && coupon.code < best.coupon.code)
    ) {
      best = { coupon, discount };
    }
  }
  return best;
}

/** Says why a typed code cannot be used for goods of this amount. */
function validateCoupon(coupon, subtotal, now) {
  if (!coupon || !coupon.isActive) {
    throw ApiError.badRequest("Coupon is invalid or inactive");
  }

  if (coupon.startsAt && coupon.startsAt > now) {
    throw ApiError.badRequest("Coupon is not active yet");
  }

  if (coupon.expiresAt && coupon.expiresAt <= now) {
    throw ApiError.badRequest("Coupon has expired");
  }

  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    throw ApiError.badRequest("Coupon usage limit has been reached");
  }

  if (coupon.minOrderTotal && subtotal.lessThan(coupon.minOrderTotal)) {
    throw ApiError.badRequest(
      `Coupon requires a minimum subtotal of ${toMoneyString(coupon.minOrderTotal)}`,
    );
  }
}

/**
 * The discount goods of this amount get: the typed code, or the store's
 * automatic offer when that takes off more, so a shopper never pays more than
 * the total the cart showed. The order and the quote before it both ask here.
 *
 * Returns { coupon, discount, isAutomatic } or null. Throws when the code
 * cannot be used.
 */
async function chooseDiscount(subtotal, { couponCode, now = new Date(), db = prisma } = {}) {
  const base = toDecimal(subtotal);

  let typed = null;
  if (couponCode) {
    const coupon = await db.coupon.findUnique({ where: { code: couponCode } });
    validateCoupon(coupon, base, now);
    typed = {
      coupon,
      discount: calculateDiscount({
        subtotal: base,
        discountType: coupon.discountType,
        value: coupon.value,
        maxDiscount: coupon.maxDiscount,
      }),
      isAutomatic: false,
    };
  }

  const automatic = await bestAutoOffer(base, { now, db });
  if (automatic && (!typed || automatic.discount.greaterThan(typed.discount))) {
    return { ...automatic, isAutomatic: true };
  }
  return typed;
}

/** What the storefront may see: the code and the rupees it takes off. */
function serialiseOffer(best) {
  return best ? { code: best.coupon.code, discount: toMoneyString(best.discount) } : null;
}

module.exports = { bestAutoOffer, chooseDiscount, serialiseOffer };
