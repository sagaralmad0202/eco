jest.mock("../src/lib/prisma", () => ({
  paymentWebhookEvent: { findMany: jest.fn() },
}));

const prisma = require("../src/lib/prisma");
const {
  listWebhookReviewEvents,
} = require("../src/modules/admin/paymentOperations.controller");

function invoke(query) {
  const req = { query };
  const res = { json: jest.fn() };
  const next = jest.fn();
  listWebhookReviewEvents(req, res, next);
  return { res, next };
}

describe("admin payment webhook review endpoint", () => {
  beforeEach(() => jest.clearAllMocks());

  test("returns a bounded page of sanitized review events", async () => {
    const rows = [
      { id: "11111111-1111-4111-8111-111111111111", status: "NEEDS_REVIEW" },
      { id: "22222222-2222-4222-8222-222222222222", status: "NEEDS_REVIEW" },
      { id: "33333333-3333-4333-8333-333333333333", status: "NEEDS_REVIEW" },
    ];
    prisma.paymentWebhookEvent.findMany.mockResolvedValue(rows);

    const { res, next } = invoke({ limit: "2" });
    await new Promise((resolve) => setImmediate(resolve));

    expect(next).not.toHaveBeenCalled();
    expect(prisma.paymentWebhookEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: "NEEDS_REVIEW" },
        take: 3,
        select: expect.not.objectContaining({
          payloadHash: true,
          rawPayload: true,
        }),
      }),
    );
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      status: "NEEDS_REVIEW",
      data: rows.slice(0, 2),
      page: {
        limit: 2,
        hasMore: true,
        nextCursor: "22222222-2222-4222-8222-222222222222",
      },
    });
  });

  test("rejects unsupported statuses without querying the database", async () => {
    const { next } = invoke({ status: "PROCESSED" });
    await new Promise((resolve) => setImmediate(resolve));

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(prisma.paymentWebhookEvent.findMany).not.toHaveBeenCalled();
  });
});
