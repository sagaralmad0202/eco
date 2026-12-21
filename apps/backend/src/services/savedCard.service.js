const { createHash } = require("crypto");

const prisma = require("../lib/prisma");
const ApiError = require("../utils/ApiError");
const { getRazorpayClient } = require("../lib/razorpay.client");

// Saved cards live at Razorpay as tokens under one Razorpay customer per user.
// eco never sees or stores a card number, expiry or CVV, and it never hands the
// Razorpay token id to the app either: cards are identified by an opaque hash of
// the token id, which only this service can map back.

function publicCardId(tokenId) {
  return createHash("sha256").update(String(tokenId)).digest("hex").slice(0, 24);
}

function toSavedCard(token) {
  const card = token.card ?? {};
  return {
    id: publicCardId(token.id),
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
  const customer = await getRazorpayClient().customers.create({
    name: user.fullName?.slice(0, 50) || "eco customer",
    email: user.email,
    ...(user.phone ? { contact: user.phone } : {}),
    fail_existing: "0",
    notes: { internalUserId: user.id },
  });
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
  const response = await getRazorpayClient().customers.fetchTokens(customerId);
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

  await getRazorpayClient().customers.deleteToken(user.razorpayCustomerId, token.id);
}

module.exports = { ensureCustomer, listSavedCards, deleteSavedCard, publicCardId };
