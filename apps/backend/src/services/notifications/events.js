const prisma = require("../../lib/prisma");
const logger = require("../../lib/logger");
const notifications = require("./notification.service");
const { toDecimal } = require("../../utils/money");
const { STORE_TIME_ZONE, storeDate } = require("../../utils/storeTime");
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

const expectedDates = (order) => {
  // Orders from the services already carry their dates; a database row does not.
  const expected = order.delivery && "from" in order.delivery ? order.delivery : expectedDelivery(order);
  return expected && !expected.late ? dates(expected) : null;
};
const arriving = (order) => expectedDates(order) && `Arriving ${expectedDates(order)}`;

/** "Linen Shirt and 1 more": people know their order by what is in it, not by its number. */
const goods = ({ items, orderNumber }) => {
  if (!items?.length) return `Order ${orderNumber}`;
  return `${items[0].productName}${items.length > 1 ? ` and ${items.length - 1} more` : ""}`;
};

/** The line on the bell: the news first, because a long product name is cut off. */
const line = (...parts) => parts.filter(Boolean).join(" · ");


const STEPS = ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"];
const STEP_NAMES = ["Confirmed", "Packed", "Shipped", "Delivered"];

/** What the shop reads about a new order: a short list to pack from. */
function shopOrderMail(order) {
  return {
    buttonLabel: "Open the order",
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

const fullDay = (moment) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: STORE_TIME_ZONE, day: "numeric", month: "long", year: "numeric" }).format(
    new Date(moment),
  );

/** What a customer reads about their order: a receipt with pictures, dates and the way to track it. */
function customerOrderMail(order, { heading, text, subject = heading }) {
  const reached = STEPS.indexOf(order.status);
  const onTheWay = reached >= 0 && order.status !== "DELIVERED";
  const delivery = expectedDates(order) ?? undefined;
  const free = toDecimal(order.shippingFee).isZero();
  return {
    subject: `${subject}: ${goods(order)}`,
    heading,
    preview: line(delivery && `Arriving ${delivery}`, `Order ${order.orderNumber}`, rupees(order.total)),
    paragraphs: [text],
    delivery,
    buttonLabel: onTheWay ? "Track your order" : "See your order",
    ...(reached >= 0 && { steps: { names: STEP_NAMES, reached } }),
    items: (order.items ?? []).map((item) => ({
      name: item.productName,
      variant: item.variantTitle,
      quantity: item.quantity,
      price: rupees(item.lineTotal),
      imageUrl: item.imageUrl,
    })),
    rows: [
      ["Subtotal", rupees(order.subtotal)],
      ...(toDecimal(order.discount).isZero()
        ? []
        : [[order.couponCode ? `Discount (${order.couponCode})` : "Discount", `−${rupees(order.discount)}`]]),
      ["Delivery", free ? "Free" : rupees(order.shippingFee)],
      ...(toDecimal(order.tax).isZero() ? [] : [["Tax", rupees(order.tax)]]),
      [isPaid(order) ? "Total paid" : "Total", rupees(order.total)],
    ],
    details: [
      ["Order number", order.orderNumber],
      ["Order date", fullDay(order.placedAt)],
    ],
    contact: "Questions about your order?",
    // The worker looks the address up, so it does not lie around in the queue.
    orderId: order.id,
  };
}

// ------------------------------ for customers ------------------------------

// status: [event, title (also the email's subject), line on the bell, heading and text of the email]
const ORDER_WORDS = {
  CONFIRMED: ["order.confirmed", "Order confirmed", (o) => line(arriving(o), goods(o)), "Thank you for your order", () => "We have received your payment and are getting your order ready. We will email you again when it ships."],
  PACKED: ["order.packed", "Order packed", (o) => line(arriving(o), goods(o)), "Your order is packed", () => "Your order is packed and will leave soon. We will email you again when it ships."],
  SHIPPED: ["order.shipped", "Order shipped", (o) => line(arriving(o), goods(o)), "Your order is on its way", () => "Good news: your order has left us and is on its way to you."],
  DELIVERED: ["order.delivered", "Order delivered", goods, "Your order has been delivered", () => "Your order has been delivered. We hope you like it."],
  CANCELLED: [
    "order.cancelled",
    "Order cancelled",
    (o) => line(isPaid(o) && `We will check your refund of ${rupees(o.total)}`, goods(o)),
    "Your order is cancelled",
    (o) =>
      `Order ${o.orderNumber} is cancelled.${isPaid(o) ? ` We will check the refund of ${rupees(o.total)} and send it back the way you paid.` : ""}`,
  ],
  RETURNED: [
    "order.returned",
    "Return received",
    (o) => line("We will check your refund", goods(o)),
    "We have your return",
    (o) => `We have your return for order ${o.orderNumber}. We will check it and then your refund.`,
  ],
};

const isPaid = (order) => (order.payments ?? []).some((payment) => payment.status === "PAID");
const statusKey = (order, status) => `${ORDER_WORDS[status][0]}:${order.id}`;

async function tellCustomer(order) {
  // An order placed without an account, or by one that is gone.
  if (!order.userId || !ORDER_WORDS[order.status]) return;
  const [event, title, message, heading, text] = ORDER_WORDS[order.status];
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
      mail: customerOrderMail(order, { subject: title, heading, text: text(order) }),
    },
  );
}

// ------------------------------- for admins -------------------------------

const ADMINS = { role: "ADMIN" };

const askForRefund = (order, short, why) =>
  notifications.create("shop.refund_check", ADMINS, {
    title: `Refund to check: ${rupees(order.total)}`,
    message: line(`${short}. Refund it in Razorpay`, goods(order)),
    actionUrl: `/orders/${order.id}`,
    entity: { type: "order", id: order.id },
    metadata: { orderNumber: order.orderNumber, amount: String(order.total) },
    actorId: order.userId,
    dedupeKey: `refund:${order.id}`,
    mail: {
      buttonLabel: "Open the order",
      paragraphs: [`Order ${order.orderNumber} ${why}, and it is paid. Refund it in Razorpay.`],
    },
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
      message: line("Ready to pack", goods(order)),
      actionUrl: `/orders/${order.id}`,
      entity: { type: "order", id: order.id },
      metadata: { orderNumber: order.orderNumber, amount: String(order.total) },
      actorId: order.userId,
      dedupeKey: `order.new:${order.id}`,
      mail: {
        ...shopOrderMail(order),
        paragraphs: [`Order ${order.orderNumber} is paid and ready to pack.`],
      },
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
    await askForRefund(order, ...(to === "CANCELLED" ? ["Cancelled", "was cancelled"] : ["Returned", "came back"]));
  }
}

async function orderCancelledByCustomer(order) {
  await tellCustomer(order);
  if (isPaid(order)) await askForRefund(order, "Cancelled by the customer", "was cancelled by the customer");
}

async function deliveryChanged(order) {
  if (!order.userId || !order.delivery || order.delivery.late) return;
  await notifications.create(
    "order.delivery_changed",
    { userId: order.userId },
    {
      title: "New delivery dates",
      message: line(`Now arriving ${dates(order.delivery)}`, goods(order)),
      actionUrl: `/orders/${order.id}`,
      entity: { type: "order", id: order.id },
      metadata: { orderNumber: order.orderNumber, from: order.delivery.from, to: order.delivery.to },
      mail: customerOrderMail(order, {
        heading: "New delivery dates",
        text: `The delivery dates of your order have changed. It is now expected ${dates(order.delivery)}.`,
      }),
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
      message: `${rupees(order.total)} did not go through. Your bag is saved, so you can try again.`,
      actionUrl: "/cart",
      entity: { type: "order", id: order.id },
      metadata: { orderNumber: order.orderNumber },
      dedupeKey: `payment.failed:${order.id}`,
      mail: {
        buttonLabel: "Go to your bag",
        paragraphs: [
          `Your payment of ${rupees(order.total)} did not go through, so your order is not placed yet. Your bag is saved and you can try again.`,
        ],
      },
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
        message: line(`We will check your refund of ${rupees(order.total)}`, goods(order)),
        actionUrl: `/orders/${order.id}`,
        entity: { type: "order", id: order.id },
        metadata: { orderNumber: order.orderNumber },
        dedupeKey: `payment.refund_due:${order.id}`,
        mail: {
          buttonLabel: "See your order",
          paragraphs: [
            `We received ${rupees(order.total)} for order ${order.orderNumber}, but it could no longer be confirmed. We will check your refund and send it back the way you paid.`,
          ],
        },
      },
    );
  }
  await askForRefund(order, "Paid but not confirmed", "could not be confirmed");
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
