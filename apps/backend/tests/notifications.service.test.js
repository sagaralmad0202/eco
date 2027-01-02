const mockStore = require("./helpers/notificationStore")();
jest.mock("../src/lib/prisma", () => mockStore.prisma);
jest.mock("../src/lib/live", () => ({ publish: jest.fn(), disconnectUser: jest.fn() }));
jest.mock("../src/lib/jobQueue", () => ({ enqueue: jest.fn().mockResolvedValue("job") }));

const live = require("../src/lib/live");
const { enqueue } = require("../src/lib/jobQueue");
const service = require("../src/services/notifications/notification.service");
const events = require("../src/services/notifications/events");
const { EVENTS, CATEGORIES, TYPES } = require("../src/services/notifications/catalogue");

const { db, addUser } = mockStore;
const hello = { title: "Order shipped", message: "On its way.", actionUrl: "/orders/1" };
const all = { page: 1, limit: 20, status: "all", sort: "newest" };
let customer;
let admin;

beforeEach(() => {
  mockStore.reset();
  jest.clearAllMocks();
  customer = addUser();
  admin = addUser({ role: "ADMIN" });
});

describe("the catalogue", () => {
  it("gives every event a known type and category", () => {
    for (const { type, category } of Object.values(EVENTS)) {
      expect(TYPES).toHaveProperty(type);
      expect(CATEGORIES).toHaveProperty(category);
    }
  });
});

describe("creating", () => {
  it("writes it, shows it live with the new count, and queues the email", async () => {
    await service.create("order.shipped", { userId: customer.id }, hello);
    expect(db.notifications).toMatchObject([{ userId: customer.id, type: "INFO", category: "orders", readAt: null }]);
    expect(live.publish).toHaveBeenCalledWith(customer.id, {
      type: "notification",
      unread: 1,
      unreadIn: { shop: 1, admin: 0 },
      notification: expect.objectContaining({ title: "Order shipped", isRead: false, app: "shop" }),
    });
    const [queue, job] = enqueue.mock.calls[0];
    expect(queue).toBe("send-email");
    expect(job).toMatchObject({ type: "notification", userId: customer.id, notificationId: db.notifications[0].id });
    expect(job.mail.button.url).toMatch(/^http.*\/orders\/1$/);
    // The worker looks the address up; it does not lie around in the queue.
    expect(JSON.stringify(job)).not.toContain(customer.email);
  });

  it("does not repeat an event that is reported twice, even at the same moment", async () => {
    const once = { ...hello, dedupeKey: "order.shipped:1" };
    await Promise.all([1, 2, 3].map(() => service.create("order.shipped", { userId: customer.id }, once)));
    expect(db.notifications).toHaveLength(1);
    expect(live.publish).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("reaches every active admin and nobody else", async () => {
    const second = addUser({ role: "ADMIN" });
    addUser({ role: "ADMIN", isActive: false });
    await service.create("shop.review_new", { role: "ADMIN" }, hello);
    expect(db.notifications.map((n) => n.userId)).toEqual([admin.id, second.id]);
  });

  it("sends no email to an address that is not confirmed", async () => {
    const unconfirmed = addUser({ emailVerifiedAt: null });
    await service.create("order.shipped", { userId: unconfirmed.id }, hello);
    expect(db.notifications).toHaveLength(1);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("refuses an event that is not in the catalogue", async () => {
    await expect(service.create("order.lost", { userId: customer.id }, hello)).rejects.toThrow("order.lost");
  });
});

describe("reading and changing", () => {
  const add = async (n, user = customer) => {
    for (let i = 1; i <= n; i += 1)
      await service.create("order.shipped", { userId: user.id }, { ...hello, title: `No. ${i}` });
  };

  it("lists pages, filters and sorts", async () => {
    await add(5);
    await service.create("payment.failed", { userId: customer.id }, { ...hello, title: "Payment" });
    await service.setRead(customer.id, db.notifications[0].id, true);
    const titles = async (query) => (await service.list(customer.id, { ...all, ...query })).items.map((n) => n.title);
    expect(await titles({ limit: 2 })).toEqual(["Payment", "No. 5"]);
    expect(await titles({ limit: 2, page: 3 })).toEqual(["No. 2", "No. 1"]);
    expect(await titles({ sort: "oldest", limit: 1 })).toEqual(["No. 1"]);
    expect(await titles({ status: "read" })).toEqual(["No. 1"]);
    expect(await titles({ type: "WARNING" })).toEqual(["Payment"]);
    expect(await titles({ category: "payments" })).toEqual(["Payment"]);
    const page = await service.list(customer.id, { ...all, limit: 4 });
    expect(page).toMatchObject({ unread: 5, pagination: { total: 6, totalPages: 2, hasNext: true } });
  });

  it("counts the unread ones and tells the other tabs", async () => {
    await add(3);
    const [first] = db.notifications;
    expect(await service.unreadCount(customer.id)).toBe(3);
    const read = await service.setRead(customer.id, first.id, true);
    expect(read).toMatchObject({ unread: 2, notification: { isRead: true } });
    expect(live.publish).toHaveBeenLastCalledWith(customer.id, { type: "changed", unread: 2, unreadIn: { shop: 2, admin: 0 } });
    expect(await service.setRead(customer.id, first.id, false)).toMatchObject({ unread: 3, notification: { isRead: false } });
  });

  it("keeps the first reading time when it is read again", async () => {
    await add(1);
    const [n] = db.notifications;
    await service.setRead(customer.id, n.id, true);
    const when = n.readAt;
    await service.setRead(customer.id, n.id, true);
    expect(n.readAt).toBe(when);
  });

  it("marks all as read, deletes one, clears the rest: only your own", async () => {
    await add(3);
    const other = addUser();
    await add(2, other);
    expect(await service.markAllRead(customer.id)).toEqual({ updated: 3, unread: 0 });
    expect(await service.unreadCount(other.id)).toBe(2);
    await service.remove(customer.id, db.notifications[0].id);
    expect(await service.clear(customer.id)).toEqual({ deleted: 2, unread: 0 });
    expect(db.notifications.map((n) => n.userId)).toEqual([other.id, other.id]);
  });

  it("treats another person's notification as not there", async () => {
    await add(1);
    const { id } = db.notifications[0];
    const stranger = addUser();
    for (const attempt of [
      () => service.get(stranger.id, id),
      () => service.setRead(stranger.id, id, true),
      () => service.remove(stranger.id, id),
      () => service.get(admin.id, id),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ statusCode: 404 });
    }
    expect(db.notifications[0].readAt).toBeNull();
  });

  it("shows an admin who also shops each thing in one app only", async () => {
    await service.create("order.confirmed", { userId: admin.id }, hello);
    await service.create("shop.order_new", { role: "ADMIN" }, hello);
    await service.create("account.password_changed", { userId: admin.id }, hello);
    const kinds = async (app, more) =>
      (await service.list(admin.id, { ...all, app, ...more })).items.map((n) => n.category).sort();
    expect(await kinds("shop")).toEqual(["account", "orders"]);
    expect(await kinds("admin")).toEqual(["account", "shop-orders"]);
    expect(await kinds("shop", { category: "orders" })).toEqual(["orders"]);
    expect(await kinds("shop", { category: "shop-orders" })).toEqual([]);
    expect(await kinds()).toHaveLength(3);
    expect(await service.markAllRead(admin.id, "shop")).toEqual({ updated: 2, unread: 0 });
    expect(await service.unreadCount(admin.id, "admin")).toBe(1);
    expect(await service.clear(admin.id, "shop")).toEqual({ deleted: 2, unread: 0 });
    expect(await kinds()).toEqual(["shop-orders"]);
  });

  it("removes notifications after half a year", async () => {
    await add(2);
    db.notifications[0].createdAt = new Date("2026-01-01");
    expect(await service.pruneOld(new Date("2026-12-24"))).toBe(1);
  });
});

describe("preferences", () => {
  it("shows each role its own switches", async () => {
    const ids = async (user) => (await service.getPreferences(user)).categories.map((c) => c.id);
    expect(await ids(customer)).toEqual(["orders", "payments", "account"]);
    expect(await ids(admin)).toEqual(["shop-orders", "shop-payments", "stock", "messages", "reviews", "customers", "account"]);
    const inShop = async (user, app) => (await service.getPreferences(user, app)).categories.map((c) => c.id);
    expect(await inShop(admin, "shop")).toEqual(["orders", "payments", "account"]);
    expect(await inShop(customer, "admin")).toEqual(["orders", "payments", "account"]);
    await service.updatePreferences(admin, { categories: [{ id: "orders", email: false }] }, "shop");
    expect((await service.getPreferences(admin, "shop")).categories[0]).toMatchObject({ id: "orders", email: false });
  });

  it("without the app, still emails, once, and shows nothing", async () => {
    await service.updatePreferences(customer, { categories: [{ id: "orders", inApp: false }] });
    const once = { ...hello, dedupeKey: "k" };
    await service.create("order.shipped", { userId: customer.id }, once);
    await service.create("order.shipped", { userId: customer.id }, once);
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(live.publish).not.toHaveBeenCalled();
    expect(await service.unreadCount(customer.id)).toBe(0);
    expect((await service.list(customer.id, all)).items).toEqual([]);
  });

  it("without email, only shows it; with neither, does nothing", async () => {
    await service.updatePreferences(customer, { email: false });
    await service.create("order.shipped", { userId: customer.id }, hello);
    expect(enqueue).not.toHaveBeenCalled();
    expect(db.notifications).toHaveLength(1);
    await service.updatePreferences(customer, { inApp: false });
    await service.create("order.shipped", { userId: customer.id }, hello);
    expect(db.notifications).toHaveLength(1);
  });

  it("always sends security news, and does not let it be switched off", async () => {
    await service.updatePreferences(customer, { inApp: false, email: false });
    await service.create("account.password_changed", { userId: customer.id }, hello);
    expect(db.notifications).toHaveLength(1);
    expect(enqueue).toHaveBeenCalledTimes(1);
    for (const id of ["account", "stock"]) {
      await expect(
        service.updatePreferences(customer, { categories: [{ id, email: false }] }),
      ).rejects.toMatchObject({ statusCode: 400 });
    }
  });
});

describe("what happens in the shop", () => {
  const order = (changes = {}) => ({
    id: "11111111-1111-4111-8111-111111111111",
    orderNumber: "ECO-1",
    userId: customer.id,
    status: "CONFIRMED",
    subtotal: "5998.00",
    total: "5998.00",
    discount: "0.00",
    shippingFee: "0.00",
    tax: "0.00",
    placedAt: new Date("2026-12-24T06:00:00Z"),
    delivery: { from: "2027-01-28", to: "2027-01-31", late: false },
    items: [{ productName: "Linen Shirt", variantTitle: "M", quantity: 2, lineTotal: "5998.00", variantId: "v1" }],
    payments: [{ status: "PAID" }],
    ...changes,
  });
  const told = (user) => db.notifications.filter((n) => n.userId === user.id).map((n) => n.event);

  it("tells the customer and the shop about a paid order, without a name in the text", async () => {
    mockStore.prisma.productVariant.findMany.mockResolvedValueOnce([
      { id: "v1", title: "M", stock: 2, product: { id: "p1", name: "Linen Shirt" } },
      { id: "v2", title: "L", stock: 0, product: { id: "p1", name: "Linen Shirt" } },
    ]);
    events.orderPaid(order());
    await events.settled();
    expect(told(customer)).toEqual(["order.confirmed"]);
    expect(told(admin).sort()).toEqual(["shop.order_new", "shop.stock_low", "shop.stock_out"]);
    expect(db.notifications.find((n) => n.event === "order.confirmed").message).toBe(
      "Arriving 28 to 31 January · Linen Shirt",
    );
    const forShop = db.notifications.find((n) => n.event === "shop.order_new");
    expect(forShop).toMatchObject({ title: "New order: ₹5,998", actorId: customer.id });
    expect(forShop.message).not.toContain(customer.fullName);
    const mail = enqueue.mock.calls.map(([, job]) => job).find((job) => job.userId === customer.id).mail;
    expect(mail).toMatchObject({
      subject: "Order confirmed: Linen Shirt",
      heading: "Thank you for your order",
      delivery: "28 to 31 January",
      button: { label: "Track your order" },
      items: [{ name: "Linen Shirt", variant: "M", quantity: 2, price: "₹5,998" }],
      details: [["Order number", "ECO-1"], ["Order date", "24 December 2026"]],
      help: { url: expect.stringMatching(/\/contact$/) },
    });
    expect(mail.steps).toEqual({ names: ["Confirmed", "Packed", "Shipped", "Delivered"], reached: 0 });
    expect(mail.rows).toEqual([
      ["Subtotal", "₹5,998"],
      ["Delivery", "Free"],
      ["Total paid", "₹5,998"],
    ]);
    // The shop keeps its short list to pack from.
    const shopMail = enqueue.mock.calls.map(([, job]) => job).find((job) => job.userId === admin.id && job.mail.rows).mail;
    expect(shopMail.subject).toBe("New order: ₹5,998");
    expect(shopMail.rows).toEqual([
      ["Linen Shirt, M × 2", "₹5,998"],
      ["Total", "₹5,998"],
    ]);
  });

  it("follows the order, says nothing about a correction, and tells it again afterwards", async () => {
    const move = async (from, to) => {
      events.orderStatusChanged(order({ status: to }), from);
      await events.settled();
    };
    await move("CONFIRMED", "PACKED");
    await move("PACKED", "SHIPPED");
    await move("SHIPPED", "PACKED"); // by mistake
    expect(told(customer)).toEqual(["order.packed", "order.shipped"]);
    await move("PACKED", "SHIPPED");
    await move("SHIPPED", "DELIVERED");
    expect(told(customer)).toEqual(["order.packed", "order.shipped", "order.shipped", "order.delivered"]);
  });

  it("asks an admin for the refund only when a cancelled order was paid", async () => {
    events.orderCancelledByCustomer(order({ status: "CANCELLED", payments: [{ status: "PENDING" }] }));
    await events.settled();
    expect(told(admin)).toEqual([]);
    events.orderStatusChanged(order({ id: "2", status: "CANCELLED" }), "CONFIRMED");
    await events.settled();
    expect(told(admin)).toEqual(["shop.refund_check"]);
  });

  it("mentions a failed payment once per order, and not when it was paid after all", async () => {
    mockStore.prisma.order.findUnique.mockResolvedValue(order({ status: "PENDING" }));
    events.paymentFailed("1");
    events.paymentFailed("1");
    await events.settled();
    expect(told(customer)).toEqual(["payment.failed"]);
    mockStore.prisma.order.findUnique.mockResolvedValue(order({ id: "2" }));
    events.paymentFailed("2");
    await events.settled();
    expect(told(customer)).toEqual(["payment.failed"]);
  });

  it("never lets a failure reach the shop", async () => {
    jest.spyOn(mockStore.prisma.user, "findMany").mockRejectedValueOnce(new Error("database away"));
    expect(() => events.passwordChanged(customer.id)).not.toThrow();
    await expect(events.settled()).resolves.toBeUndefined();
  });
});
