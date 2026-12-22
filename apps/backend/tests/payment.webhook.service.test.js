const { createHash, createHmac } = require("crypto");

jest.mock("../src/lib/prisma", () => ({
  payment: {
    findUnique: jest.fn(),
    updateMany: jest.fn(),
  },
  paymentWebhookEvent: {
    upsert: jest.fn(),
    updateMany: jest.fn(),
  },
}));

jest.mock("../src/services/payment.service", () => ({
  assertGatewayPayment: jest.fn(),
  finalizeCapturedPayment: jest.fn(),
}));

jest.mock("../src/services/savedCard.service", () => ({
  refundVerificationFromWebhook: jest.fn(),
}));

const prisma = require("../src/lib/prisma");
const savedCardService = require("../src/services/savedCard.service");
const env = require("../src/config/env");
const paymentService = require("../src/services/payment.service");
const {
  handleRazorpayWebhook,
  verifyWebhookSignature,
} = require("../src/services/payment.webhook.service");

function sign(rawBody) {
  return createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
}

function capturedEvent() {
  const body = {
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_webhook123",
          order_id: "order_webhook123",
          amount: 8500,
          currency: "INR",
          status: "captured",
        },
      },
    },
  };
  const rawBody = Buffer.from(JSON.stringify(body));
  return { body, rawBody, signature: sign(rawBody) };
}

describe("Razorpay webhook service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.paymentWebhookEvent.upsert.mockImplementation(({ create }) =>
      Promise.resolve({ id: "webhook-row-1", ...create, status: "RECEIVED" }),
    );
    prisma.paymentWebhookEvent.updateMany.mockResolvedValue({ count: 1 });
    prisma.payment.findUnique.mockResolvedValue({
      id: "payment-row-1",
      providerOrderId: "order_webhook123",
      amount: "85.00",
      currency: "INR",
      status: "PENDING",
    });
    paymentService.finalizeCapturedPayment.mockResolvedValue({
      confirmed: true,
      refundRequired: false,
    });
  });

  test("checks the signature against the exact raw request bytes", () => {
    const rawBody = Buffer.from('{"event":"payment.captured"}');
    const signature = sign(rawBody);

    expect(
      verifyWebhookSignature(rawBody, signature, env.RAZORPAY_WEBHOOK_SECRET),
    ).toBe(true);
    expect(
      verifyWebhookSignature(
        Buffer.from('{ "event": "payment.captured" }'),
        signature,
        env.RAZORPAY_WEBHOOK_SECRET,
      ),
    ).toBe(false);
    expect(verifyWebhookSignature(rawBody, signature, undefined)).toBe(false);
  });

  test.each([
    [true, "PROCESSED"],
    [false, "IGNORED"],
  ])("with no local payment, a card verification refund of %s marks the event %s", async (refunded, status) => {
    prisma.payment.findUnique.mockResolvedValue(null);
    savedCardService.refundVerificationFromWebhook.mockResolvedValue(refunded);
    const event = capturedEvent();

    await expect(
      handleRazorpayWebhook({ ...event, eventId: "evt_card" }),
    ).resolves.toEqual({ duplicate: false, status });
    expect(paymentService.finalizeCapturedPayment).not.toHaveBeenCalled();
  });

  test("a failed card verification refund stays retryable", async () => {
    prisma.payment.findUnique.mockResolvedValue(null);
    savedCardService.refundVerificationFromWebhook.mockRejectedValue(new Error("gateway down"));

    await expect(
      handleRazorpayWebhook({ ...capturedEvent(), eventId: "evt_card" }),
    ).rejects.toMatchObject({ retryWebhook: true });
  });

  test("finalizes a captured payment and persists event completion", async () => {
    const event = capturedEvent();

    const result = await handleRazorpayWebhook({
      ...event,
      eventId: "evt_123",
    });

    expect(result).toEqual({ duplicate: false, status: "PROCESSED" });
    expect(paymentService.assertGatewayPayment).toHaveBeenCalledWith(
      event.body.payload.payment.entity,
      expect.objectContaining({ providerPaymentId: "pay_webhook123" }),
    );
    expect(paymentService.finalizeCapturedPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentId: "payment-row-1",
        providerPaymentId: "pay_webhook123",
        signature: null,
      }),
    );
    expect(prisma.paymentWebhookEvent.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: "webhook-row-1", status: { in: ["RECEIVED", "FAILED"] } },
        data: expect.objectContaining({ status: "PROCESSED" }),
      }),
    );
  });

  test("does not reapply a provider event already marked processed", async () => {
    const event = capturedEvent();
    prisma.paymentWebhookEvent.upsert.mockResolvedValueOnce({
      id: "webhook-row-1",
      providerEventId: "evt_123",
      payloadHash: createHash("sha256").update(event.rawBody).digest("hex"),
      eventType: "payment.captured",
      providerPaymentId: "pay_webhook123",
      providerOrderId: "order_webhook123",
      status: "PROCESSED",
    });

    const result = await handleRazorpayWebhook({
      ...event,
      eventId: "evt_123",
    });

    expect(result).toEqual({ duplicate: true, status: "PROCESSED" });
    expect(prisma.payment.findUnique).not.toHaveBeenCalled();
    expect(paymentService.finalizeCapturedPayment).not.toHaveBeenCalled();
  });

  test("records a captured but unfulfillable payment for manual review", async () => {
    const event = capturedEvent();
    paymentService.finalizeCapturedPayment.mockResolvedValueOnce({
      confirmed: false,
      refundRequired: true,
    });

    const result = await handleRazorpayWebhook({
      ...event,
      eventId: "evt_123",
    });

    expect(result.status).toBe("NEEDS_REVIEW");
    expect(prisma.paymentWebhookEvent.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "NEEDS_REVIEW" }),
      }),
    );
  });

  test("marks processing failures retryable so the provider redelivers", async () => {
    const event = capturedEvent();
    paymentService.finalizeCapturedPayment.mockRejectedValueOnce(
      new Error("database temporarily unavailable"),
    );

    await expect(
      handleRazorpayWebhook({ ...event, eventId: "evt_123" }),
    ).rejects.toMatchObject({ retryWebhook: true });

    expect(prisma.paymentWebhookEvent.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          lastError: "Error",
        }),
      }),
    );
  });

  test("does not request redelivery for a signed payload with invalid fields", async () => {
    const body = {
      event: "payment.captured",
      payload: { payment: { entity: {} } },
    };
    const rawBody = Buffer.from(JSON.stringify(body));

    await expect(
      handleRazorpayWebhook({
        rawBody,
        signature: sign(rawBody),
        eventId: "evt_invalid_capture",
        body,
      }),
    ).rejects.toMatchObject({ statusCode: 400, retryWebhook: false });

    expect(prisma.paymentWebhookEvent.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
  });

  test("rejects reuse of an event id with different signed bytes", async () => {
    const event = capturedEvent();
    prisma.paymentWebhookEvent.upsert.mockResolvedValueOnce({
      id: "webhook-row-1",
      providerEventId: "evt_reused",
      payloadHash: "different-payload-hash",
      eventType: "payment.captured",
      providerPaymentId: "pay_webhook123",
      providerOrderId: "order_webhook123",
      status: "PROCESSED",
    });

    await expect(
      handleRazorpayWebhook({ ...event, eventId: "evt_reused" }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
