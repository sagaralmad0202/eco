const prisma = require("../../lib/prisma");
const logger = require("../../lib/logger");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");
const { toMoneyString } = require("../../utils/money");

const money = (value) => (value == null ? null : toMoneyString(value));

function serialise(coupon) {
  return {
    ...coupon,
    value: money(coupon.value),
    minOrderTotal: money(coupon.minOrderTotal),
    maxDiscount: money(coupon.maxDiscount),
  };
}

async function listCoupons({ page, limit, q }) {
  const where = q ? { code: { contains: q, mode: "insensitive" } } : {};
  const [total, coupons] = await Promise.all([
    prisma.coupon.count({ where }),
    prisma.coupon.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { items: coupons.map(serialise), pagination: pagination(page, limit, total) };
}

async function createCoupon(adminId, data) {
  const coupon = await prisma.coupon.create({ data });
  logger.info({ audit: "coupon.create", adminId, coupon: coupon.code }, "Admin added a coupon");
  return serialise(coupon);
}

// The code cannot be changed: past orders refer to a coupon by its code.
async function updateCoupon(adminId, id, data) {
  const before = await prisma.coupon.findUnique({ where: { id } });
  if (!before) throw ApiError.notFound("Coupon not found");
  const coupon = await prisma.coupon.update({ where: { id }, data });
  logger.info(
    { audit: "coupon.update", adminId, before: serialise(before), after: serialise(coupon) },
    "Admin edited a coupon",
  );
  return serialise(coupon);
}

/** Past orders keep their code and discount: both are copied onto the order. */
async function deleteCoupon(adminId, id) {
  const coupon = await prisma.coupon.findUnique({ where: { id } });
  if (!coupon) throw ApiError.notFound("Coupon not found");
  await prisma.coupon.delete({ where: { id } });
  logger.info({ audit: "coupon.delete", adminId, before: serialise(coupon) }, "Admin deleted a coupon");
}

module.exports = { listCoupons, createCoupon, updateCoupon, deleteCoupon };
