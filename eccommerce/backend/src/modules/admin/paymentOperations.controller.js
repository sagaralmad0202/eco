const prisma = require("../../lib/prisma");
const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");

const REVIEW_STATUSES = new Set(["NEEDS_REVIEW", "FAILED"]);

function parseLimit(value) {
  if (value === undefined) return 50;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw ApiError.badRequest("limit must be an integer between 1 and 100");
  }
  return Math.min(parsed, 100);
}

async function listWebhookReviewEvents(req, res) {
  const status = req.query.status ?? "NEEDS_REVIEW";
  if (typeof status !== "string" || !REVIEW_STATUSES.has(status)) {
    throw ApiError.badRequest("status must be NEEDS_REVIEW or FAILED");
  }

  const limit = parseLimit(req.query.limit);
  const cursor = req.query.cursor;
  if (
    cursor !== undefined &&
    (typeof cursor !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        cursor,
      ))
  ) {
    throw ApiError.badRequest("cursor is invalid");
  }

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

  res.json({
    success: true,
    status,
    data,
    page: {
      limit,
      hasMore,
      nextCursor: hasMore ? data[data.length - 1].id : null,
    },
  });
}

module.exports = {
  listWebhookReviewEvents: asyncHandler(listWebhookReviewEvents),
};
