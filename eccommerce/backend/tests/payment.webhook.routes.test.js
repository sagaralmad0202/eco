const { createHmac } = require("crypto");

jest.mock("../src/lib/prisma", () => ({
  paymentWebhookEvent: {
    upsert: jest.fn(({ create }) =>
      Promise.resolve({ id: "webhook-row-1", ...create, status: "RECEIVED" }),
    ),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
}));

const request = require("supertest");
const env = require("../src/config/env");
const prisma = require("../src/lib/prisma");
const app = require("../src/app");

describe("Razorpay webhook route", () => {
  beforeEach(() => jest.clearAllMocks());

  test("accepts a signed provider event without shopper authentication", async () => {
    const rawBody = JSON.stringify({ event: "merchant.test" });
    const signature = createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
      .update(Buffer.from(rawBody))
      .digest("hex");

    const response = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-event-id", "evt_test_signed")
      .set("x-razorpay-signature", signature)
      .send(rawBody);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      received: true,
      duplicate: false,
      status: "IGNORED",
    });
    expect(prisma.paymentWebhookEvent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { providerEventId: "evt_test_signed" },
        create: expect.objectContaining({
          eventType: "merchant.test",
          status: "RECEIVED",
        }),
      }),
    );
  });
});
