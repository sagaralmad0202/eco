const { createHash, createHmac, timingSafeEqual } = require("crypto");

const prisma = require("../lib/prisma");
const env = require("../config/env");
const ApiError = require("../utils/ApiError");
const logger = require("../lib/logger");
const events = require("./notifications/events");
const {
  assertGatewayPayment,
  finalizeCapturedPayment,
} = require("./payment.service");
const { refundVerificationFromWebhook } = require("./savedCard.service");

function verifyWebhookSignature(rawBody, signature, secret) {
  if (
    !Buffer.isBuffer(rawBody) ||
    !secret ||
    !/^[a-f0-9]{64}$/i.test(signature ?? "")
  ) {
    return false;
  }

  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return (
    received.length === expected.length && timingSafeEqual(expected, received)
  );
}

function paymentEntityFromEvent(body) {
  return body?.payload?.payment?.entity ?? null;
}

function paymentSnapshot(entity) {
  return {
    id: entity.id,
    order_id: entity.order_id,
    amount: entity.amount,
    currency: entity.currency,
    status: entity.status,
    captured_at: entity.captured_at,
  };
}

async function handleRazorpayWebhook({ rawBody, signature, eventId, body }) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    throw ApiError.serviceUnavailable("Razorpay webhook is not configured");
  }

  if (
    !verifyWebhookSignature(rawBody, signature, env.RAZORPAY_WEBHOOK_SECRET)
  ) {
    throw ApiError.unauthorized("Razorpay webhook signature is invalid");
  }

  if (
    typeof eventId !== "string" ||
    eventId.length < 1 ||
    eventId.length > 255
  ) {
    throw ApiError.badRequest("Razorpay event id is missing or invalid");
  }

  const eventType = body?.event;
  if (typeof eventType !== "string" || eventType.length > 100) {
    throw ApiError.badRequest("Razorpay event type is missing or invalid");
  }

  const payloadHash = createHash("sha256").update(rawBody).digest("hex");
  const entity = paymentEntityFromEvent(body);
  const event = await prisma.paymentWebhookEvent.upsert({
    where: { providerEventId: eventId },
    create: {
      providerEventId: eventId,
      payloadHash,
      eventType,
      providerPaymentId: entity?.id ?? null,
      providerOrderId: entity?.order_id ?? null,
      status: "RECEIVED",
    },
    update: {},
  });

  if (
    event.payloadHash !== payloadHash ||
    event.eventType !== eventType ||
    event.providerPaymentId !== (entity?.id ?? null) ||
    event.providerOrderId !== (entity?.order_id ?? null)
  ) {
    throw ApiError.badRequest(
      "Razorpay event id was reused with different data",
    );
  }

  if (
    event.status === "PROCESSED" ||
    event.status === "NEEDS_REVIEW" ||
    event.status === "IGNORED"
  ) {
    return { duplicate: true, status: event.status };
  }

  await prisma.paymentWebhookEvent.updateMany({
    where: { id: event.id, status: { in: ["RECEIVED", "FAILED"] } },
    data: { attempts: { increment: 1 }, lastError: null },
  });

  try {
    const result = await processPaymentEvent(eventType, entity);
    const status = result.needsReview
      ? "NEEDS_REVIEW"
      : result.ignored
        ? "IGNORED"
        : "PROCESSED";
    await prisma.paymentWebhookEvent.updateMany({
      where: { id: event.id, status: { in: ["RECEIVED", "FAILED"] } },
      data: {
        status,
        processedAt: new Date(),
        lastError: null,
      },
    });
    return { duplicate: false, status };
  } catch (error) {
    await prisma.paymentWebhookEvent.updateMany({
      where: { id: event.id, status: { in: ["RECEIVED", "FAILED"] } },
      data: {
        status: "FAILED",
        lastError: String(error.code || error.name || "PROCESSING_ERROR").slice(
          0,
          120,
        ),
      },
    });
    // A signed payload that fails validation will not become valid on retry.
    // Database/provider failures remain retryable so Razorpay can redeliver.
    error.retryWebhook = !(
      error instanceof ApiError &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    );
    throw error;
  }
}

async function processPaymentEvent(eventType, entity) {
  if (eventType !== "payment.captured" && eventType !== "payment.failed") {
    logger.info({ eventType }, "Ignored unsupported Razorpay webhook event");
    return { ignored: true };
  }

  if (
    !entity ||
    typeof entity.id !== "string" ||
    typeof entity.order_id !== "string" ||
    !Number.isInteger(entity.amount) ||
    typeof entity.currency !== "string"
  ) {
    throw ApiError.badRequest(
      "Razorpay payment event is missing required fields",
    );
  }

  const payment = await prisma.payment.findUnique({
    where: { providerOrderId: entity.order_id },
  });

  if (!payment) {
    // Adding a card is a Rs 1 payment with no local order: make sure it is refunded.
    if (
      eventType === "payment.captured" &&
      (await refundVerificationFromWebhook(entity))
    ) {
      return { ignored: false };
    }
    logger.warn(
      {
        eventType,
        providerOrderId: entity.order_id,
        providerPaymentId: entity.id,
      },
      "Razorpay webhook did not match a local payment attempt",
    );
    return { ignored: true };
  }

  assertGatewayPayment(entity, {
    ...payment,
    providerPaymentId: entity.id,
  });

  if (eventType === "payment.failed") {
    if (entity.status !== "failed") return { ignored: true };
    const failed = await prisma.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "FAILED",
        providerPaymentId: entity.id,
        rawPayload: paymentSnapshot(entity),
      },
    });
    if (failed.count === 1) events.paymentFailed(payment.orderId);
    return { ignored: false };
  }

  if (entity.status !== "captured") return { ignored: true };

  const result = await finalizeCapturedPayment({
    paymentId: payment.id,
    providerPaymentId: entity.id,
    signature: null,
    payload: paymentSnapshot(entity),
  });
  if (result.refundRequired) {
    logger.error(
      {
        paymentId: payment.id,
        providerPaymentId: entity.id,
        providerOrderId: entity.order_id,
      },
      "Captured Razorpay payment needs manual refund review",
    );
  }
  return { ignored: false, needsReview: Boolean(result.refundRequired) };
}

module.exports = {
  handleRazorpayWebhook,
  verifyWebhookSignature,
};
