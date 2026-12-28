const { createHash, createHmac, timingSafeEqual } = require("crypto");

const prisma = require("../lib/prisma");
const ApiError = require("../utils/ApiError");
const env = require("../config/env");
const logger = require("../lib/logger");
const { razorpay } = require("../lib/razorpay");

// Saved cards live at Razorpay as tokens under one Razorpay customer per user.
// This server never receives or stores a card number or CVV, and it never hands the
// Razorpay token id to the app either: cards are identified by an opaque hash of
// the token id, which only this service can map back.
//
// Razorpay only creates a token as part of a card payment, so adding a card is a
// Rs 1 payment made straight from the app to Razorpay, refunded as soon as it is seen
// (by confirmCardVerification, or by the webhook if the app never reports back).

const VERIFICATION_AMOUNT = 100; // paise; the smallest amount Razorpay accepts
const VERIFICATION_PURPOSE = "card_verification";

function publicCardId(tokenId) {
  return createHash("sha256").update(String(tokenId)).digest("hex").slice(0, 24);
}

function toSavedCard(token) {
  const card = token.card ?? {};
  return {
    id: publicCardId(token.id),
    name: card.name?.trim() || null,
    network: card.network ?? null,
    type: card.type ?? null, // "credit" | "debit" | "prepaid"
    issuer: card.issuer ?? null,
    last4: card.last4 ?? null,
    expiryMonth: card.expiry_month ?? null,
    expiryYear: card.expiry_year ?? null,
  };
}

// Returns the user's Razorpay customer id, creating the customer on first use.
async function ensureCustomer(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, fullName: true, phone: true, razorpayCustomerId: true },
  });
  if (!user) throw ApiError.notFound("User not found");
  if (user.razorpayCustomerId) return user.razorpayCustomerId;

  // fail_existing "0" returns the existing customer for this email instead of an
  // error, so a retry after a lost response never creates a second customer.
  const customer = await razorpay((client) =>
    client.customers.create({
      name: user.fullName?.slice(0, 50) || "eco customer",
      email: user.email,
      ...(user.phone ? { contact: user.phone } : {}),
      fail_existing: "0",
      notes: { internalUserId: user.id },
    }),
  );
  if (!customer?.id?.startsWith("cust_")) {
    throw new Error("Razorpay returned an invalid customer");
  }

  // Only set it if no concurrent request set it first.
  await prisma.user.updateMany({
    where: { id: userId, razorpayCustomerId: null },
    data: { razorpayCustomerId: customer.id },
  });
  const saved = await prisma.user.findUnique({
    where: { id: userId },
    select: { razorpayCustomerId: true },
  });
  return saved?.razorpayCustomerId ?? customer.id;
}

async function fetchCardTokens(customerId) {
  const response = await razorpay((client) => client.customers.fetchTokens(customerId));
  return (response?.items ?? []).filter((token) => token?.method === "card" && token.card);
}

async function listSavedCards(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { razorpayCustomerId: true },
  });
  if (!user) throw ApiError.notFound("User not found");
  if (!user.razorpayCustomerId) return [];

  const tokens = await fetchCardTokens(user.razorpayCustomerId);
  return tokens.map(toSavedCard);
}

async function deleteSavedCard(userId, cardId) {
  if (!/^[a-f0-9]{24}$/.test(String(cardId))) {
    throw ApiError.notFound("Saved card not found");
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { razorpayCustomerId: true },
  });
  if (!user?.razorpayCustomerId) throw ApiError.notFound("Saved card not found");

  const tokens = await fetchCardTokens(user.razorpayCustomerId);
  const token = tokens.find((item) => publicCardId(item.id) === cardId);
  if (!token) throw ApiError.notFound("Saved card not found");

  await razorpay((client) => client.customers.deleteToken(user.razorpayCustomerId, token.id));
}

// Starts adding a card: a Rs 1 Razorpay order the app pays with the new card.
async function startCardVerification(userId) {
  const customerId = await ensureCustomer(userId);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, phone: true },
  });

  let order;
  try {
    order = await razorpay((client) =>
      client.orders.create({
        amount: VERIFICATION_AMOUNT,
        currency: "INR",
        receipt: `card-${Date.now().toString(36)}`,
        notes: { purpose: VERIFICATION_PURPOSE, internalUserId: userId },
      }),
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw ApiError.badGateway("Could not start card verification. Please retry.");
  }
  if (!order?.id?.startsWith("order_") || order.amount !== VERIFICATION_AMOUNT) {
    throw ApiError.badGateway("Could not start card verification. Please retry.");
  }

  return {
    keyId: env.RAZORPAY_KEY_ID,
    customerId,
    razorpayOrderId: order.id,
    amount: order.amount,
    currency: order.currency,
    email: user?.email ?? null,
    contact: user?.phone ?? null,
  };
}

function isVerificationOrder(order) {
  return (
    order?.amount === VERIFICATION_AMOUNT &&
    order?.notes?.purpose === VERIFICATION_PURPOSE
  );
}

function isFullyRefunded(payment) {
  return payment.status === "refunded" || payment.refund_status === "full";
}

// Gives the Rs 1 back. Safe to repeat and to race with the webhook: Razorpay refuses to
// refund more than was paid, so a second full refund is an error, not a double refund.
async function refundVerification(payment) {
  if (isFullyRefunded(payment)) return;
  if (payment.status === "authorized") {
    await razorpay((client) => client.payments.capture(payment.id, payment.amount, payment.currency));
  }
  try {
    await razorpay((client) =>
      client.payments.refund(payment.id, {
        amount: payment.amount,
        notes: { purpose: VERIFICATION_PURPOSE },
      }),
    );
  } catch (error) {
    const latest = await razorpay((client) => client.payments.fetch(payment.id)).catch(() => null);
    if (!latest || !isFullyRefunded(latest)) throw error;
  }
}

function signatureMatches(orderId, paymentId, signature) {
  const expected = createHmac("sha256", env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(expected, received);
}

// The app says the Rs 1 payment went through: check that with Razorpay, refund it, and
// return the card Razorpay saved (null if it saved none).
async function confirmCardVerification(
  userId,
  { razorpayOrderId, razorpayPaymentId, razorpaySignature },
) {
  if (!signatureMatches(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
    throw ApiError.badRequest("Razorpay signature verification failed");
  }

  let order;
  let payment;
  try {
    [order, payment] = await Promise.all([
      razorpay((client) => client.orders.fetch(razorpayOrderId)),
      razorpay((client) => client.payments.fetch(razorpayPaymentId)),
    ]);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw ApiError.badGateway("Could not confirm the card with Razorpay. Please retry.");
  }

  // The order's own notes, not the caller, say whose verification this is.
  if (!isVerificationOrder(order) || order.notes.internalUserId !== userId) {
    throw ApiError.notFound("Card verification not found");
  }
  if (payment.order_id !== order.id || payment.amount !== VERIFICATION_AMOUNT) {
    throw ApiError.badRequest("Razorpay payment details do not match the card verification");
  }
  if (!["authorized", "captured", "refunded"].includes(payment.status)) {
    throw ApiError.badRequest("The card could not be verified");
  }

  // The card is already saved at this point, so a failed refund must not look like a
  // failed save. It is logged for support, and the webhook tries again on its own.
  let refunded = true;
  try {
    await refundVerification(payment);
  } catch (error) {
    refunded = false;
    logger.error(
      { providerPaymentId: payment.id, reason: error?.error?.code ?? error?.message },
      "Card verification refund failed",
    );
  }

  let card = null;
  if (payment.token_id) {
    const customerId = await ensureCustomer(userId);
    const tokens = await fetchCardTokens(customerId).catch(() => []);
    const token = tokens.find((item) => item.id === payment.token_id);
    if (token) card = toSavedCard(token);
  }
  return { card, refunded };
}

// Webhook path: refunds a captured verification payment even if the app was closed
// before it could confirm. Returns false when the payment is not a card verification.
async function refundVerificationFromWebhook(entity) {
  if (entity.amount !== VERIFICATION_AMOUNT) return false;
  const order = await razorpay((client) => client.orders.fetch(entity.order_id));
  if (!isVerificationOrder(order)) return false;
  // The event is a snapshot; the app's confirmation may have refunded it since.
  await refundVerification(await razorpay((client) => client.payments.fetch(entity.id)));
  return true;
}

module.exports = {
  ensureCustomer,
  listSavedCards,
  deleteSavedCard,
  startCardVerification,
  confirmCardVerification,
  refundVerificationFromWebhook,
  publicCardId,
};
