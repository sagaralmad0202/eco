const { createHmac, randomUUID, timingSafeEqual } = require("crypto");

const prisma = require("../lib/prisma");
const {
  CHECKOUT_TRANSACTION_OPTIONS,
} = require("../lib/transactionOptions");
const env = require("../config/env");
const events = require("./notifications/events");
const logger = require("../lib/logger");
const ApiError = require("../utils/ApiError");
const { toMinorUnits, toMoneyString } = require("../utils/money");
const { orderInclude, serialiseOrder } = require("./order.service");
const { razorpay } = require("../lib/razorpay");

const CREATING_PREFIX = "creating_";
const completeOrderInclude = orderInclude;

class StockUnavailableError extends Error {
  constructor(item) {
    super(`Insufficient stock for ${item.productName} (${item.variantTitle})`);
    this.item = item;
  }
}

function safeSignatureMatch(message, receivedSignature, secret) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(receivedSignature ?? "")) {
    return false;
  }

  const expected = createHmac("sha256", secret).update(message).digest();
  const received = Buffer.from(receivedSignature, "hex");

  return (
    received.length === expected.length && timingSafeEqual(expected, received)
  );
}

function verifyCheckoutSignature({
  providerOrderId,
  providerPaymentId,
  signature,
}) {
  return safeSignatureMatch(
    `${providerOrderId}|${providerPaymentId}`,
    signature,
    env.RAZORPAY_KEY_SECRET,
  );
}

function assertPayableOrder(order) {
  if (!order) throw ApiError.notFound("Order not found");

  if (
    order.status === "CONFIRMED" ||
    order.payments.some((p) => p.status === "PAID")
  ) {
    throw ApiError.conflict("Order is already paid");
  }

  if (order.status !== "PENDING") {
    throw ApiError.conflict(
      `An order in ${order.status} status cannot be paid`,
    );
  }

  if (order.expiresAt && order.expiresAt < new Date()) {
    throw ApiError.conflict(
      "Order reservation has expired; please create a new order",
    );
  }

  if (order.total.lessThanOrEqualTo(0)) {
    throw ApiError.badRequest("Order amount must be greater than zero");
  }
}

async function claimPaymentAttempt(userId, orderId) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, userId },
      include: { payments: { orderBy: { createdAt: "desc" } } },
    });

    if (
      order &&
      (order.status === "CONFIRMED" ||
        order.payments.some((payment) => payment.status === "PAID"))
    ) {
      return { order, alreadyPaid: true };
    }

    assertPayableOrder(order);

    // A failed try leaves the Razorpay order open for the next one. Staying with it
    // means a payment that did go through is found, and is never made twice.
    const reusable = order.payments.find(
      (payment) =>
        ["PENDING", "FAILED"].includes(payment.status) &&
        payment.providerOrderId?.startsWith("order_"),
    );

    if (reusable) return { order, payment: reusable, existing: true };

    if (
      order.payments.some((payment) =>
        payment.providerOrderId?.startsWith(CREATING_PREFIX),
      )
    ) {
      throw ApiError.conflict("Payment setup is already in progress");
    }

    const claim = `${CREATING_PREFIX}${randomUUID().replaceAll("-", "")}`;
    const placeholder = order.payments.find(
      (payment) => !payment.providerOrderId && payment.status !== "PAID",
    );

    if (placeholder) {
      const updated = await tx.payment.updateMany({
        where: {
          id: placeholder.id,
          providerOrderId: null,
          status: { in: ["PENDING", "FAILED"] },
        },
        data: {
          providerOrderId: claim,
          status: "PENDING",
          amount: order.total,
          currency: order.currency,
        },
      });

      if (updated.count !== 1) {
        throw ApiError.conflict("Payment setup is already in progress");
      }

      return {
        order,
        payment: { ...placeholder, providerOrderId: claim, status: "PENDING" },
        existing: false,
      };
    }

    const payment = await tx.payment.create({
      data: {
        orderId: order.id,
        provider: "razorpay",
        providerOrderId: claim,
        amount: order.total,
        currency: order.currency,
        status: "PENDING",
      },
    });

    return { order, payment, existing: false };
  }, CHECKOUT_TRANSACTION_OPTIONS);
}

function createOrderResponse(order, payment, providerOrderId, created) {
  return {
    created,
    orderId: order.id,
    orderNumber: order.orderNumber,
    razorpayOrderId: providerOrderId,
    amount: toMinorUnits(order.total),
    displayAmount: toMoneyString(order.total),
    currency: order.currency,
    keyId: env.RAZORPAY_KEY_ID,
    paymentAttemptId: payment.id,
  };
}

async function createRazorpayOrder(userId, orderId) {
  const claimed = await claimPaymentAttempt(userId, orderId);

  if (claimed.alreadyPaid && claimed.order.status === "CONFIRMED") {
    const order = await prisma.order.findUnique({
      where: { id: claimed.order.id },
      include: completeOrderInclude,
    });
    return {
      created: false,
      reconciled: true,
      confirmed: true,
      order: serialiseOrder(order),
    };
  }

  if (claimed.alreadyPaid) {
    throw ApiError.conflict(
      "Payment was received and is still being reconciled. Please check your order status before trying again.",
    );
  }

  if (claimed.existing) {
    const reconciled = await reconcileCapturedPayment(claimed.payment);
    if (reconciled) {
      return {
        created: false,
        reconciled: true,
        ...reconciled,
      };
    }

    return createOrderResponse(
      claimed.order,
      claimed.payment,
      claimed.payment.providerOrderId,
      false,
    );
  }

  const amount = toMinorUnits(claimed.order.total);

  try {
    const gatewayOrder = await razorpay((client) =>
      client.orders.create({
        amount,
        currency: claimed.order.currency,
        receipt: claimed.order.orderNumber,
        notes: {
          internalOrderId: claimed.order.id,
          internalOrderNumber: claimed.order.orderNumber,
        },
      }),
    );

    if (
      !gatewayOrder?.id?.startsWith("order_") ||
      gatewayOrder.amount !== amount ||
      gatewayOrder.currency !== claimed.order.currency
    ) {
      throw new Error("Razorpay returned inconsistent order data");
    }

    const persisted = await prisma.payment.updateMany({
      where: {
        id: claimed.payment.id,
        providerOrderId: claimed.payment.providerOrderId,
        status: "PENDING",
      },
      data: {
        providerOrderId: gatewayOrder.id,
        rawPayload: gatewayOrder,
      },
    });

    if (persisted.count !== 1) {
      throw new Error(
        "Payment attempt changed while Razorpay order was created",
      );
    }

    return createOrderResponse(
      claimed.order,
      claimed.payment,
      gatewayOrder.id,
      true,
    );
  } catch (error) {
    await prisma.payment.updateMany({
      where: {
        id: claimed.payment.id,
        providerOrderId: claimed.payment.providerOrderId,
      },
      data: {
        providerOrderId: null,
        status: "FAILED",
        rawPayload: {
          stage: "razorpay_order_creation",
          message: error.message || "Razorpay order creation failed",
        },
      },
    });

    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "Could not start Razorpay checkout. Please retry.");
  }
}

function assertGatewayPayment(payment, internalPayment) {
  const expectedAmount = toMinorUnits(internalPayment.amount);

  if (
    payment.id !== internalPayment.providerPaymentId &&
    internalPayment.providerPaymentId
  ) {
    throw ApiError.conflict("Payment id does not match this payment attempt");
  }

  if (
    payment.order_id !== internalPayment.providerOrderId ||
    payment.amount !== expectedAmount ||
    payment.currency !== internalPayment.currency
  ) {
    throw ApiError.badRequest(
      "Razorpay payment details do not match the order",
    );
  }
}

async function removeOrderedItemsFromCart(tx, userId, orderItems) {
  if (!userId) return;

  const bought = orderItems.filter((item) => item.variantId);
  if (!bought.length) return;
  const ids = bought.map((item) => item.variantId);
  const quantities = bought.map((item) => item.quantity);

  // Only what was bought leaves the cart. Pieces that were added while the
  // customer was paying stay in it.
  await tx.$executeRaw`
    WITH line AS (
      SELECT i."id", i."quantity" - bought."quantity" AS "left"
      FROM unnest(${ids}::uuid[], ${quantities}::int[]) AS bought ("variantId", "quantity")
      JOIN "cart_items" i ON i."variantId" = bought."variantId"
      JOIN "carts" c ON c."id" = i."cartId" AND c."userId" = ${userId}::uuid
    ), gone AS (
      DELETE FROM "cart_items" i USING line WHERE i."id" = line."id" AND line."left" <= 0
    )
    UPDATE "cart_items" i SET "quantity" = line."left", "updatedAt" = timezone('UTC', now())
    FROM line WHERE i."id" = line."id" AND line."left" > 0`;
}

async function recordCapturedButUnfulfillable({
  paymentId,
  providerPaymentId,
  signature,
  payload,
}) {
  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw ApiError.notFound("Payment attempt not found");

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "PAID",
        providerPaymentId,
        signature: signature ?? payment.signature,
        rawPayload: payload,
      },
    });

    await tx.order.updateMany({
      where: { id: payment.orderId, status: "PENDING" },
      data: { status: "CANCELLED" },
    });

    const order = await tx.order.findUnique({
      where: { id: payment.orderId },
      include: completeOrderInclude,
    });

    return {
      confirmed: false,
      stockFailure: true,
      refundRequired: true,
      order: serialiseOrder(order),
    };
  }, CHECKOUT_TRANSACTION_OPTIONS);
  events.paidButNotConfirmed(result.order);
  return result;
}

async function finalizeCapturedPayment({
  paymentId,
  providerPaymentId,
  signature,
  payload,
}) {
  // Razorpay reports a payment more than once. Only the call that confirmed the
  // order tells people about it, and only after that is really saved.
  let confirmedNow = false;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: {
          order: { include: { items: true } },
        },
      });

      if (!payment) throw ApiError.notFound("Payment attempt not found");

      if (payment.status === "PAID") {
        const order = await tx.order.findUnique({
          where: { id: payment.orderId },
          include: completeOrderInclude,
        });
        return {
          confirmed: order.status === "CONFIRMED",
          stockFailure: order.status === "CANCELLED",
          refundRequired: order.status === "CANCELLED",
          order: serialiseOrder(order),
        };
      }

      if (payment.order.status !== "PENDING") {
        throw new StockUnavailableError({
          productName: "Order",
          variantTitle: payment.order.status,
        });
      }

      if (payment.order.expiresAt && payment.order.expiresAt < new Date()) {
        throw new StockUnavailableError({
          productName: "Order",
          variantTitle: "EXPIRED",
        });
      }

      // This conditional update is the idempotency claim. Concurrent client
      // verification requests serialize on this row; only one can change it
      // from PENDING/FAILED to PAID. Webhook processing shares this guard and
      // uses its event ledger for provider-event deduplication.
      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: { in: ["PENDING", "FAILED"] } },
        data: {
          status: "PAID",
          providerPaymentId,
          signature: signature ?? payment.signature,
          rawPayload: payload,
        },
      });

      if (claimed.count !== 1) {
        throw ApiError.conflict("Payment state changed; retry verification");
      }

      // Stock was already reserved atomically at order creation (createOrder).
      // Payment confirmation commits the reservation and moves order to CONFIRMED.
      // Only from PENDING: the customer or the expiry sweep may have cancelled the
      // order since it was read above, and then its stock is already given back.
      const confirmed = await tx.order.updateMany({
        where: { id: payment.order.id, status: "PENDING" },
        data: { status: "CONFIRMED" },
      });
      if (confirmed.count !== 1) {
        throw new StockUnavailableError({
          productName: "Order",
          variantTitle: "CANCELLED",
        });
      }

      await removeOrderedItemsFromCart(
        tx,
        payment.order.userId,
        payment.order.items,
      );

      const order = await tx.order.findUnique({
        where: { id: payment.order.id },
        include: completeOrderInclude,
      });

      confirmedNow = true;
      return {
        confirmed: true,
        stockFailure: false,
        refundRequired: false,
        order: serialiseOrder(order),
      };
    }, CHECKOUT_TRANSACTION_OPTIONS);
    if (confirmedNow) events.orderPaid(result.order);
    return result;
  } catch (error) {
    if (!(error instanceof StockUnavailableError)) throw error;

    // The gateway has already captured money. Preserve that financial truth,
    // cancel fulfillment, and surface the need for a refund instead of lying
    // that payment failed or allowing inventory to go negative.
    return recordCapturedButUnfulfillable({
      paymentId,
      providerPaymentId,
      signature,
      payload: { ...payload, fulfillmentError: error.message },
    });
  }
}

/**
 * Takes the money of a payment the bank has approved. Razorpay usually does that
 * by itself a moment later; the customer should not have to wait for it.
 * Resolves with the payment as it is now: still "authorized" if that did not work.
 */
async function captureAuthorized(gatewayPayment) {
  const { id, amount, currency } = gatewayPayment;
  try {
    return await razorpay((client) => client.payments.capture(id, amount, currency));
  } catch (error) {
    logger.warn({ err: error, providerPaymentId: id }, "An approved payment could not be captured");
  }
  try {
    // Refused, for example, because Razorpay captured it in the meantime.
    return await razorpay((client) => client.payments.fetch(id));
  } catch {
    return gatewayPayment;
  }
}

const isStillPayable = (order) =>
  order.status === "PENDING" && !(order.expiresAt && order.expiresAt < new Date());

async function reconcileCapturedPayment(payment) {
  let collection;
  try {
    collection = await razorpay((client) =>
      client.orders.fetchPayments(payment.providerOrderId),
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      502,
      "Could not check the existing payment with Razorpay. Please retry.",
    );
  }

  const captured = (collection.items ?? []).filter(
    (candidate) => candidate.status === "captured",
  );

  if (captured.length === 0) {
    // Approved by the bank, so the customer has paid: never offer to pay again.
    const approved = (collection.items ?? []).find(
      (candidate) => candidate.status === "authorized",
    );
    if (!approved) return null;
    assertGatewayPayment(approved, { ...payment, providerPaymentId: approved.id });
    const now = await captureAuthorized(approved);
    if (now.status !== "captured") {
      throw ApiError.conflict(
        "Your payment was received and is being confirmed. Please check again in a minute.",
      );
    }
    captured.push(now);
  }
  if (captured.length > 1) {
    throw ApiError.conflict(
      "Multiple captured payments were found for this order. Contact support.",
    );
  }

  const gatewayPayment = captured[0];
  assertGatewayPayment(gatewayPayment, {
    ...payment,
    providerPaymentId: gatewayPayment.id,
  });

  return finalizeCapturedPayment({
    paymentId: payment.id,
    providerPaymentId: gatewayPayment.id,
    signature: null,
    payload: gatewayPayment,
  });
}

/**
 * Confirms an unpaid order if Razorpay has the money for it. Razorpay may not
 * have told us yet, for example when a UPI payment was approved after the
 * customer had closed the payment window.
 */
async function confirmIfPaid(userId, orderId) {
  const attempts = await prisma.payment.findMany({
    where: {
      status: { in: ["PENDING", "FAILED"] },
      providerOrderId: { startsWith: "order_" },
      order: { id: orderId, userId, status: "PENDING" },
    },
    orderBy: { createdAt: "desc" },
  });
  for (const attempt of attempts) {
    if (await reconcileCapturedPayment(attempt)) return;
  }
}

async function verifyRazorpayPayment(userId, data) {
  const order = await prisma.order.findFirst({
    where: { id: data.orderId, userId },
    include: { payments: { orderBy: { createdAt: "desc" } } },
  });

  if (!order) throw ApiError.notFound("Order not found");

  const payment = order.payments.find(
    (candidate) => candidate.providerOrderId === data.razorpayOrderId,
  );
  if (!payment) throw ApiError.notFound("Payment attempt not found");

  if (
    payment.status === "PAID" &&
    payment.providerPaymentId === data.razorpayPaymentId
  ) {
    const currentOrder = await prisma.order.findUnique({
      where: { id: order.id },
      include: completeOrderInclude,
    });
    return {
      confirmed: currentOrder.status === "CONFIRMED",
      stockFailure: currentOrder.status === "CANCELLED",
      refundRequired: currentOrder.status === "CANCELLED",
      order: serialiseOrder(currentOrder),
    };
  }

  // The order id in the HMAC input comes from our database. The callback copy
  // is used only to locate a matching owned attempt, never as authority.
  if (
    !verifyCheckoutSignature({
      providerOrderId: payment.providerOrderId,
      providerPaymentId: data.razorpayPaymentId,
      signature: data.razorpaySignature,
    })
  ) {
    throw ApiError.badRequest("Razorpay signature verification failed");
  }

  let gatewayPayment;
  try {
    gatewayPayment = await razorpay((client) =>
      client.payments.fetch(data.razorpayPaymentId),
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "Could not confirm payment with Razorpay. Retry.");
  }

  // One Razorpay order can see several tries: a wrong OTP, then a good one. Until
  // one of them is paid, the id saved here may be that of an earlier, failed try.
  assertGatewayPayment(gatewayPayment, {
    ...payment,
    providerPaymentId:
      payment.status === "PAID" ? payment.providerPaymentId : data.razorpayPaymentId,
  });

  if (gatewayPayment.status === "authorized" && isStillPayable(order)) {
    gatewayPayment = await captureAuthorized(gatewayPayment);
  }

  if (gatewayPayment.status === "failed") {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: { not: "PAID" } },
      data: {
        status: "FAILED",
        providerPaymentId: data.razorpayPaymentId,
        signature: data.razorpaySignature,
        rawPayload: gatewayPayment,
      },
    });
    events.paymentFailed(payment.orderId);
    throw ApiError.badRequest("Razorpay payment failed");
  }

  if (gatewayPayment.status !== "captured") {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: { not: "PAID" } },
      data: {
        providerPaymentId: data.razorpayPaymentId,
        signature: data.razorpaySignature,
        rawPayload: gatewayPayment,
      },
    });
    return { confirmed: false, processing: true, order: serialiseOrder(order) };
  }

  return finalizeCapturedPayment({
    paymentId: payment.id,
    providerPaymentId: data.razorpayPaymentId,
    signature: data.razorpaySignature,
    payload: gatewayPayment,
  });
}

module.exports = {
  createRazorpayOrder,
  confirmIfPaid,
  verifyRazorpayPayment,
  verifyCheckoutSignature,
  assertGatewayPayment,
  finalizeCapturedPayment,
};
