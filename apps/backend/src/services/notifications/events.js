const prisma = require("../../lib/prisma");
const logger = require("../../lib/logger");
const notifications = require("./notification.service");
const { toDecimal } = require("../../utils/money");
const { storeDate } = require("../../utils/storeTime");
const { expectedDelivery } = require("../../utils/delivery");

// What happens in the shop, in words. The services call these after their own
// change is saved. They return at once and never throw: an order that is paid
// stays paid, whether or not a notification could be written.
//
// Admins read about customers here. Their names are never written into a text,
// only linked (actorId), so they disappear when an account is deleted.

const LOW_STOCK = 5; // the same line the stock page draws

// ------------------------------- background -------------------------------

const running = new Set();

const inBackground = (name, work) =>
  function announce(...args) {
    const task = Promise.resolve()
      .then(() => work(...args))
      .catch((err) => logger.error({ err, event: name }, "Could not send a notification"))
      .finally(() => running.delete(task));
    running.add(task);
  };

/** Waits for what is still being sent: at shutdown and in tests. */
const settled = async () => {
  while (running.size) await Promise.all(running);
};

// ---------------------------------- words ----------------------------------

const rupees = (amount) => {
  const value = toDecimal(amount);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: value.isInteger() ? 0 : 2,
  }).format(value.toNumber());
};

const day = (date, options) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", ...options }).format(new Date(`${date}T00:00:00Z`));

/** "28 to 31 December" */
function dates({ from, to }) {
  const month = { month: "long" };
  if (from === to) return day(to, month);
  return `${from.slice(0, 7) === to.slice(0, 7) ? day(from) : day(from, month)} to ${day(to, month)}`;
}

const sentence = (order) => {
  // Orders from the services already carry their dates; a database row does not.
  const expected = order.delivery && "from" in order.delivery ? order.delivery : expectedDelivery(order);
  return expected && !expected.late ? ` Expected ${dates(expected)}.` : "";
};

const pieces = (items) => items.reduce((n, item) => n + item.quantity, 0);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const STEPS = ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"];
const STEP_NAMES = ["Confirmed", "Packed", "Shipped", "Delivered"];

/** The order in an email: how far it is, and what is in it. */
function orderMail(order, buttonLabel) {
  const reached = STEPS.indexOf(order.status);
  return {
    buttonLabel,
    ...(reached >= 0 && { steps: { names: STEP_NAMES, reached } }),
    rows: [
      ...(order.items ?? []).map((item) => [
        `${item.productName}${item.variantTitle ? `, ${item.variantTitle}` : ""} × ${item.quantity}`,
        rupees(item.lineTotal),
      ]),
      ...(toDecimal(order.discount).isZero() ? [] : [["Discount", `−${rupees(order.discount)}`]]),
      ...(toDecimal(order.shippingFee).isZero() ? [] : [["Delivery", rupees(order.shippingFee)]]),
      ...(toDecimal(order.tax).isZero() ? [] : [["Tax", rupees(order.tax)]]),
      ["Total", rupees(order.total)],
    ],
  };
}

// ------------------------------ for customers ------------------------------

const ORDER_WORDS = {
  CONFIRMED: ["order.confirmed", "Order confirmed", (o) => `Your payment for order ${o.orderNumber} went through.${sentence(o)}`],
  PACKED: ["order.packed", "Order packed", (o) => `Order ${o.orderNumber} is packed and will leave soon.${sentence(o)}`],
  SHIPPED: ["order.shipped", "Order shipped", (o) => `Order ${o.orderNumber} is on its way.${sentence(o)}`],
  DELIVERED: ["order.delivered", "Order delivered", (o) => `Order ${o.orderNumber} has been delivered. We hope you like it.`],
  CANCELLED: [
    "order.cancelled",
    "Order cancelled",
    (o) =>
      `Order ${o.orderNumber} is cancelled.${isPaid(o) ? ` We will check the refund of ${rupees(o.total)} and send it back the way you paid.` : ""}`,
  ],
  RETURNED: [
    "order.returned",
    "Return received",
    (o) => `We have your return for order ${o.orderNumber}. We will check it and then your refund.`,
  ],
};

const isPaid = (order) => (order.payments ?? []).some((payment) => payment.status === "PAID");
const statusKey = (order, status) => `${ORDER_WORDS[status][0]}:${order.id}`;

async function tellCustomer(order) {
  // An order placed without an account, or by one that is gone.
  if (!order.userId || !ORDER_WORDS[order.status]) return;
  const [event, title, message] = ORDER_WORDS[order.status];
  await notifications.create(
    event,
    { userId: order.userId },
    {
      title,
      message: message(order),
      actionUrl: `/orders/${order.id}`,
      entity: { type: "order", id: order.id },
      metadata: { orderNumber: order.orderNumber, status: order.status },
      dedupeKey: statusKey(order, order.status),
      mail: orderMail(order, ["CONFIRMED", "PACKED", "SHIPPED"].includes(order.status) ? "Track your order" : "See your order"),
    },
  );
}

// ------------------------------- for admins -------------------------------

const ADMINS = { role: "ADMIN" };

const askForRefund = (order, why) =>
  notifications.create("shop.refund_check", ADMINS, {
    title: `Refund to check: ${rupees(order.total)}`,
    message: `Order ${order.orderNumber} ${why}, and it is paid. Refund it in Razorpay.`,
    actionUrl: `/orders/${order.id}`,
    entity: { type: "order", id: order.id },
    metadata: { orderNumber: order.orderNumber, amount: String(order.total) },
    actorId: order.userId,
    dedupeKey: `refund:${order.id}`,
    mail: { buttonLabel: "Open the order" },
  });

/** Sizes of this order that are now low or gone. Told once a day each. */
async function checkStock(order) {
  const ids = (order.items ?? []).map((item) => item.variantId).filter(Boolean);
  if (!ids.length) return;
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: ids }, stock: { lte: LOW_STOCK }, isActive: true, product: { isActive: true } },
    select: { id: true, title: true, stock: true, product: { select: { id: true, name: true } } },
  });
  for (const { id, title, stock, product } of variants) {
    const out = stock <= 0;
    await notifications.create(out ? "shop.stock_out" : "shop.stock_low", ADMINS, {
      title: out ? "Sold out" : "Low stock",
      message: `${product.name}, ${title}: ${out ? "none left" : `${stock} left`}.`,
      actionUrl: `/products/${product.id}`,
      entity: { type: "product", id: product.id },
      metadata: { variantId: id, stock },
      dedupeKey: `stock.${out ? "out" : "low"}:${id}:${storeDate()}`,
      mail: { buttonLabel: "Open the product" },
    });
  }
}

// ------------------------------- the events -------------------------------

/** A payment came in and the order is confirmed. */
async function orderPaid(order) {
  // Not one after the other failing: the customer and the shop are told apart.
  const results = await Promise.allSettled([
    tellCustomer(order),
    notifications.create("shop.order_new", ADMINS, {
      title: `New order: ${rupees(order.total)}`,
      message: `Order ${order.orderNumber} with ${plural(pieces(order.items), "item")} is paid and ready to pack.`,
      actionUrl: `/orders/${order.id}`,
      entity: { type: "order", id: order.id },
      metadata: { orderNumber: order.orderNumber, amount: String(order.total) },
      actorId: order.userId,
      dedupeKey: `order.new:${order.id}`,
      mail: { ...orderMail(order, "Open the order"), steps: undefined },
    }),
    checkStock(order),
  ]);
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
}

const RANK = { CONFIRMED: 0, PACKED: 1, SHIPPED: 2, DELIVERED: 3, RETURNED: 4 };

/** An admin changed the status. A step back is a correction: nobody is told. */
async function orderStatusChanged(order, from) {
  const to = order.status;
  if (to !== "CANCELLED" && RANK[to] < RANK[from]) {
    const undone = Object.keys(RANK).filter((status) => RANK[status] > RANK[to] && RANK[status] <= RANK[from]);
    if (order.userId) {
      await notifications.forget(
        order.userId,
        undone.map((status) => statusKey(order, status)),
      );
    }
    return;
  }
  await tellCustomer(order);
  if ((to === "CANCELLED" || to === "RETURNED") && isPaid(order)) {
    await askForRefund(order, to === "CANCELLED" ? "was cancelled" : "came back");
  }
}

async function orderCancelledByCustomer(order) {
  await tellCustomer(order);
  if (isPaid(order)) await askForRefund(order, "was cancelled by the customer");
}

async function deliveryChanged(order) {
  if (!order.userId || !order.delivery || order.delivery.late) return;
  await notifications.create(
    "order.delivery_changed",
    { userId: order.userId },
    {
      title: "New delivery dates",
      message: `Order ${order.orderNumber} is now expected ${dates(order.delivery)}.`,
      actionUrl: `/orders/${order.id}`,
      entity: { type: "order", id: order.id },
      metadata: { orderNumber: order.orderNumber, from: order.delivery.from, to: order.delivery.to },
      mail: orderMail(order, "Track your order"),
    },
  );
}

/** Once per order: Razorpay lets a customer try several times in a row. */
async function paymentFailed(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, userId: true, orderNumber: true, total: true, status: true },
  });
  // Paid with another try in the meantime, or given up.
  if (!order?.userId || order.status !== "PENDING") return;
  await notifications.create(
    "payment.failed",
    { userId: order.userId },
    {
      title: "Payment not completed",
      message: `Your payment of ${rupees(order.total)} did not go through, so your order is not placed yet. Your bag is saved and you can try again.`,
      actionUrl: "/cart",
      entity: { type: "order", id: order.id },
      metadata: { orderNumber: order.orderNumber },
      dedupeKey: `payment.failed:${order.id}`,
      mail: { buttonLabel: "Go to your bag" },
    },
  );
}

/** Money arrived for an order that could no longer be confirmed. */
async function paidButNotConfirmed(order) {
  if (order.userId) {
    await notifications.create(
      "payment.refund_due",
      { userId: order.userId },
      {
        title: "We could not confirm your order",
        message: `We received ${rupees(order.total)} for order ${order.orderNumber}, but it could no longer be confirmed. We will check your refund and send it back the way you paid.`,
        actionUrl: `/orders/${order.id}`,
        entity: { type: "order", id: order.id },
        metadata: { orderNumber: order.orderNumber },
        dedupeKey: `payment.refund_due:${order.id}`,
        mail: { buttonLabel: "See your order" },
      },
    );
  }
  await askForRefund(order, "could not be confirmed");
}

const messageReceived = ({ id, userId }) =>
  notifications.create("shop.message_new", ADMINS, {
    title: "New message",
    message: "Somebody wrote to the shop through the contact page.",
    actionUrl: "/messages",
    entity: { type: "message", id },
    actorId: userId ?? undefined,
    dedupeKey: `message:${id}`,
    mail: { buttonLabel: "Read the message" },
  });

const reviewWritten = ({ id, rating, userId, product }) =>
  notifications.create("shop.review_new", ADMINS, {
    title: `New review: ${rating} out of 5`,
    message: `For ${product.name}.`,
    actionUrl: "/reviews",
    entity: { type: "review", id },
    metadata: { productId: product.id, rating },
    actorId: userId,
    dedupeKey: `review:${id}`,
    mail: { buttonLabel: "Read the review" },
  });

/** The address is confirmed, so from now on emails arrive. */
async function customerJoined({ id }) {
  await notifications.create(
    "account.welcome",
    { userId: id },
    {
      title: "Welcome to eco",
      message: "Your account is ready. We will tell you here and by email how your orders are doing.",
      actionUrl: "/shop",
      dedupeKey: "welcome",
      mail: { buttonLabel: "Start shopping" },
    },
  );
  await notifications.create("shop.customer_new", ADMINS, {
    title: "New customer",
    message: "Somebody created an account.",
    actionUrl: `/customers/${id}`,
    entity: { type: "customer", id },
    actorId: id,
    dedupeKey: `customer:${id}`,
    mail: { buttonLabel: "Open the customer" },
  });
}

const passwordChanged = (userId) =>
  notifications.create(
    "account.password_changed",
    { userId },
    {
      title: "Password changed",
      message:
        "The password of your eco account was just changed. If that was not you, reset your password now and write to us.",
      actionUrl: (user) => (user.role === "ADMIN" ? "/account/security" : "/account-password"),
      mail: { buttonLabel: "Check your account" },
    },
  );

const events = {
  orderPaid,
  orderStatusChanged,
  orderCancelledByCustomer,
  deliveryChanged,
  paymentFailed,
  paidButNotConfirmed,
  messageReceived,
  reviewWritten,
  customerJoined,
  passwordChanged,
};

module.exports = {
  ...Object.fromEntries(Object.entries(events).map(([name, work]) => [name, inBackground(name, work)])),
  settled,
};
