const prisma = require("../../lib/prisma");
const adminReads = require("../../lib/adminReads");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");
const { toMoneyString } = require("../../utils/money");
const { startOfStoreDay, addDays } = require("../../utils/storeTime");

// Money was taken but the order was cancelled or returned afterwards. The shop
// does not record refunds, so a person has to check these in Razorpay.
const REFUND_TO_CHECK = { status: "PAID", order: { status: { in: ["CANCELLED", "RETURNED"] } } };

const select = {
  id: true,
  provider: true,
  providerOrderId: true,
  providerPaymentId: true,
  amount: true,
  status: true,
  rawPayload: true,
  createdAt: true,
  updatedAt: true,
  order: {
    select: {
      id: true,
      orderNumber: true,
      status: true,
      shippingName: true,
      user: { select: { id: true, fullName: true, email: true } },
    },
  },
};

const SORTS = {
  newest: [{ createdAt: "desc" }, { id: "asc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  amount_desc: [{ amount: "desc" }, { id: "asc" }],
  amount_asc: [{ amount: "asc" }, { id: "asc" }],
};

/** Razorpay counts in paise. */
const fromPaise = (paise) => (Number.isFinite(paise) ? toMoneyString(paise / 100) : null);
const text = (value) => (typeof value === "string" && value ? value : null);

/**
 * Only named fields leave the gateway's answer: it also holds the customer's
 * UPI address, card id and signature data, which no screen needs.
 */
function serialise({ rawPayload, ...payment }) {
  const raw = rawPayload && typeof rawPayload === "object" ? rawPayload : {};
  return {
    ...payment,
    amount: toMoneyString(payment.amount),
    method: text(raw.method),
    bank: text(raw.bank),
    wallet: text(raw.wallet),
    fee: payment.status === "PAID" ? fromPaise(raw.fee) : null,
    failure: text(raw.error_description),
    refundToCheck: payment.status === "PAID" && ["CANCELLED", "RETURNED"].includes(payment.order.status),
  };
}

function searchWhere({ q, from, to, method }) {
  const contains = q ? { contains: q, mode: "insensitive" } : null;
  return {
    ...(contains && {
      OR: [
        { providerPaymentId: contains },
        { providerOrderId: contains },
        { order: { orderNumber: contains } },
        { order: { shippingName: contains } },
        { order: { user: { email: contains } } },
      ],
    }),
    ...(method && { rawPayload: { path: ["method"], equals: method } }),
    ...((from || to) && {
      createdAt: {
        ...(from && { gte: startOfStoreDay(from) }),
        ...(to && { lt: startOfStoreDay(addDays(to, 1)) }),
      },
    }),
  };
}

async function listPayments({ page, limit, sort, status, ...filters }) {
  const base = searchWhere(filters);
  const tab = status === "CHECK" ? REFUND_TO_CHECK : status ? { status } : {};
  const where = { AND: [base, tab] };
  const [total, payments, groups, check] = await Promise.all([
    prisma.payment.count({ where }),
    adminReads.payment.findMany({ where, orderBy: SORTS[sort], skip: (page - 1) * limit, take: limit, select }),
    prisma.payment.groupBy({ by: ["status"], where: base, _count: { _all: true }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { AND: [base, REFUND_TO_CHECK] }, _count: true, _sum: { amount: true } }),
  ]);
  const summary = Object.fromEntries(
    groups.map((g) => [g.status, { count: g._count._all, amount: toMoneyString(g._sum.amount) }]),
  );
  summary.CHECK = { count: check._count, amount: toMoneyString(check._sum.amount) };
  return { items: payments.map(serialise), summary, pagination: pagination(page, limit, total) };
}

async function getPayment(id) {
  const payment = await adminReads.payment.findUnique({ where: { id }, select });
  if (!payment) throw ApiError.notFound("Payment not found");
  const ids = [
    payment.providerPaymentId && { providerPaymentId: payment.providerPaymentId },
    payment.providerOrderId && { providerOrderId: payment.providerOrderId },
  ].filter(Boolean);
  const events = ids.length
    ? await prisma.paymentWebhookEvent.findMany({
        where: { OR: ids },
        orderBy: { receivedAt: "asc" },
        select: { id: true, eventType: true, status: true, lastError: true, receivedAt: true },
      })
    : [];
  return { ...serialise(payment), events };
}

module.exports = { listPayments, getPayment };
