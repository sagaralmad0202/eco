const prisma = require("../lib/prisma");
const ApiError = require("../utils/ApiError");

async function listWebhookReviewEvents({ status, limit, cursor }) {
  let events;
  try {
    events = await prisma.paymentWebhookEvent.findMany({
      where: { status },
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        providerEventId: true,
        eventType: true,
        providerPaymentId: true,
        providerOrderId: true,
        status: true,
        attempts: true,
        lastError: true,
        receivedAt: true,
        processedAt: true,
      },
    });
  } catch (error) {
    if (error.code === "P2025") {
      throw ApiError.badRequest("cursor no longer exists");
    }
    throw error;
  }

  const hasMore = events.length > limit;
  const data = events.slice(0, limit);

  return {
    status,
    data,
    page: {
      limit,
      hasMore,
      nextCursor: hasMore ? data[data.length - 1].id : null,
    },
  };
}

module.exports = { listWebhookReviewEvents };
