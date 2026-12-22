const { createHmac } = require("crypto");

const mockGateway = {
  orders: { create: jest.fn(), fetch: jest.fn() },
  payments: { fetch: jest.fn(), capture: jest.fn(), refund: jest.fn() },
  customers: { create: jest.fn(), fetchTokens: jest.fn(), deleteToken: jest.fn() },
};
const mockPrisma = {
  user: { findUnique: jest.fn(), updateMany: jest.fn() },
};

jest.mock("../src/lib/prisma", () => mockPrisma);
jest.mock("../src/lib/razorpay.client", () => ({
  getRazorpayClient: () => mockGateway,
}));

const service = require("../src/services/savedCard.service");

const USER_ID = "8c04efed-21f2-4389-9782-e4ec3aacd702";
const CARD_TOKEN = {
  id: "token_SecretTok1",
  method: "card",
  card: {
    network: "Visa",
    type: "credit",
    issuer: "HDFC",
    last4: "1111",
    expiry_month: 12,
    expiry_year: 2030,
    name: "Iris Watson",
    // Fields Razorpay may add must never leak through.
    token_iin: "Should Not Leak",
  },
};

beforeEach(() => jest.resetAllMocks());

describe("ensureCustomer", () => {
  test("returns the stored customer without calling Razorpay", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: USER_ID, email: "a@b.co", fullName: "A", phone: null, razorpayCustomerId: "cust_Existing1" });
    await expect(service.ensureCustomer(USER_ID)).resolves.toBe("cust_Existing1");
    expect(mockGateway.customers.create).not.toHaveBeenCalled();
  });

  test("creates a customer once and stores it only if none was set", async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ id: USER_ID, email: "a@b.co", fullName: "A", phone: null, razorpayCustomerId: null })
      .mockResolvedValueOnce({ razorpayCustomerId: "cust_New1" });
    mockGateway.customers.create.mockResolvedValue({ id: "cust_New1" });

    await expect(service.ensureCustomer(USER_ID)).resolves.toBe("cust_New1");
    expect(mockGateway.customers.create).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.co", fail_existing: "0" }));
    expect(mockPrisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: USER_ID, razorpayCustomerId: null },
      data: { razorpayCustomerId: "cust_New1" },
    });
  });

  test("rejects an invalid gateway customer", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: USER_ID, email: "a@b.co", fullName: "A", phone: null, razorpayCustomerId: null });
    mockGateway.customers.create.mockResolvedValue({ id: "nope" });
    await expect(service.ensureCustomer(USER_ID)).rejects.toThrow();
    expect(mockPrisma.user.updateMany).not.toHaveBeenCalled();
  });
});

describe("listSavedCards", () => {
  test("is empty for a user without a customer", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ razorpayCustomerId: null });
    await expect(service.listSavedCards(USER_ID)).resolves.toEqual([]);
    expect(mockGateway.customers.fetchTokens).not.toHaveBeenCalled();
  });

  test("returns only safe card fields and an opaque id, never the token id", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ razorpayCustomerId: "cust_1" });
    mockGateway.customers.fetchTokens.mockResolvedValue({
      items: [CARD_TOKEN, { id: "token_Upi", method: "upi", vpa: { username: "x" } }],
    });

    const cards = await service.listSavedCards(USER_ID);
    expect(cards).toEqual([
      {
        id: service.publicCardId("token_SecretTok1"),
        name: "Iris Watson",
        network: "Visa",
        type: "credit",
        issuer: "HDFC",
        last4: "1111",
        expiryMonth: 12,
        expiryYear: 2030,
      },
    ]);
    expect(JSON.stringify(cards)).not.toContain("token_SecretTok1");
    expect(JSON.stringify(cards)).not.toContain("Should Not Leak");
  });
});

describe("deleteSavedCard", () => {
  test("deletes the matching token for this user's customer", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ razorpayCustomerId: "cust_1" });
    mockGateway.customers.fetchTokens.mockResolvedValue({ items: [CARD_TOKEN] });

    await service.deleteSavedCard(USER_ID, service.publicCardId("token_SecretTok1"));
    expect(mockGateway.customers.deleteToken).toHaveBeenCalledWith("cust_1", "token_SecretTok1");
  });

  test("404s for an unknown or malformed id without calling delete", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ razorpayCustomerId: "cust_1" });
    mockGateway.customers.fetchTokens.mockResolvedValue({ items: [CARD_TOKEN] });

    await expect(service.deleteSavedCard(USER_ID, "a".repeat(24))).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.deleteSavedCard(USER_ID, "token_SecretTok1")).rejects.toMatchObject({ statusCode: 404 });
    expect(mockGateway.customers.deleteToken).not.toHaveBeenCalled();
  });

  test("404s when the user has no customer", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ razorpayCustomerId: null });
    await expect(service.deleteSavedCard(USER_ID, "a".repeat(24))).rejects.toMatchObject({ statusCode: 404 });
  });
});

const VERIFY_ORDER = {
  id: "order_Card1",
  amount: 100,
  currency: "INR",
  notes: { purpose: "card_verification", internalUserId: USER_ID },
};
const VERIFY_PAYMENT = {
  id: "pay_Card1",
  order_id: "order_Card1",
  amount: 100,
  currency: "INR",
  status: "captured",
  refund_status: null,
  token_id: "token_SecretTok1",
};
const sign = (orderId, paymentId) =>
  createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
const CONFIRM = {
  razorpayOrderId: "order_Card1",
  razorpayPaymentId: "pay_Card1",
  razorpaySignature: sign("order_Card1", "pay_Card1"),
};

describe("startCardVerification", () => {
  test("creates a Rs 1 order marked as this user's card verification", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: USER_ID, email: "a@b.co", fullName: "A", phone: "9876543210", razorpayCustomerId: "cust_1" });
    mockGateway.orders.create.mockResolvedValue(VERIFY_ORDER);

    await expect(service.startCardVerification(USER_ID)).resolves.toEqual({
      keyId: process.env.RAZORPAY_KEY_ID,
      customerId: "cust_1",
      razorpayOrderId: "order_Card1",
      amount: 100,
      currency: "INR",
      email: "a@b.co",
      contact: "9876543210",
    });
    expect(mockGateway.orders.create).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 100, currency: "INR", notes: VERIFY_ORDER.notes }),
    );
  });
});

describe("confirmCardVerification", () => {
  beforeEach(() => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: USER_ID, razorpayCustomerId: "cust_1" });
    mockGateway.orders.fetch.mockResolvedValue(VERIFY_ORDER);
    mockGateway.payments.fetch.mockResolvedValue(VERIFY_PAYMENT);
    mockGateway.payments.refund.mockResolvedValue({ id: "rfnd_1" });
    mockGateway.customers.fetchTokens.mockResolvedValue({ items: [CARD_TOKEN] });
  });

  test("refunds the Rs 1 and returns the saved card without its token id", async () => {
    const result = await service.confirmCardVerification(USER_ID, CONFIRM);
    expect(result).toMatchObject({ refunded: true, card: { last4: "1111", network: "Visa", name: "Iris Watson" } });
    expect(JSON.stringify(result)).not.toContain("token_SecretTok1");
    expect(mockGateway.payments.refund).toHaveBeenCalledWith("pay_Card1", expect.objectContaining({ amount: 100 }));
    expect(mockGateway.payments.capture).not.toHaveBeenCalled();
  });

  test("captures an authorised payment first so that it can be refunded", async () => {
    mockGateway.payments.fetch.mockResolvedValue({ ...VERIFY_PAYMENT, status: "authorized" });
    await service.confirmCardVerification(USER_ID, CONFIRM);
    expect(mockGateway.payments.capture).toHaveBeenCalledWith("pay_Card1", 100, "INR");
    expect(mockGateway.payments.refund).toHaveBeenCalledTimes(1);
  });

  test("does not refund twice when the webhook got there first", async () => {
    mockGateway.payments.fetch.mockResolvedValue({ ...VERIFY_PAYMENT, status: "refunded", refund_status: "full" });
    await expect(service.confirmCardVerification(USER_ID, CONFIRM)).resolves.toMatchObject({ refunded: true, card: { last4: "1111" } });
    expect(mockGateway.payments.refund).not.toHaveBeenCalled();
  });

  test("treats losing the refund race as refunded", async () => {
    mockGateway.payments.refund.mockRejectedValue({ statusCode: 400 });
    mockGateway.payments.fetch
      .mockResolvedValueOnce(VERIFY_PAYMENT)
      .mockResolvedValueOnce({ ...VERIFY_PAYMENT, refund_status: "full" });
    await expect(service.confirmCardVerification(USER_ID, CONFIRM)).resolves.toMatchObject({ refunded: true });
  });

  test("still returns the saved card, and says so, when the refund fails", async () => {
    mockGateway.payments.refund.mockRejectedValue(new Error("gateway down"));
    await expect(service.confirmCardVerification(USER_ID, CONFIRM)).resolves.toMatchObject({ refunded: false, card: { last4: "1111" } });
  });

  test("refunds but returns no card when Razorpay saved none", async () => {
    mockGateway.payments.fetch.mockResolvedValue({ ...VERIFY_PAYMENT, token_id: null });
    await expect(service.confirmCardVerification(USER_ID, CONFIRM)).resolves.toEqual({ refunded: true, card: null });
  });

  test("rejects a forged signature before calling Razorpay", async () => {
    await expect(
      service.confirmCardVerification(USER_ID, { ...CONFIRM, razorpaySignature: "0".repeat(64) }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(mockGateway.payments.fetch).not.toHaveBeenCalled();
  });

  test.each([
    ["another user's verification", { ...VERIFY_ORDER, notes: { ...VERIFY_ORDER.notes, internalUserId: "someone-else" } }],
    ["a shop order", { ...VERIFY_ORDER, amount: 8500, notes: { internalOrderId: "x" } }],
  ])("never refunds %s", async (_label, order) => {
    mockGateway.orders.fetch.mockResolvedValue(order);
    await expect(service.confirmCardVerification(USER_ID, CONFIRM)).rejects.toMatchObject({ statusCode: 404 });
    expect(mockGateway.payments.refund).not.toHaveBeenCalled();
  });
});

describe("refundVerificationFromWebhook", () => {
  const entity = { id: "pay_Card1", order_id: "order_Card1", amount: 100, currency: "INR" };

  test("refunds a verification the app never confirmed", async () => {
    mockGateway.orders.fetch.mockResolvedValue(VERIFY_ORDER);
    mockGateway.payments.fetch.mockResolvedValue(VERIFY_PAYMENT);
    await expect(service.refundVerificationFromWebhook(entity)).resolves.toBe(true);
    expect(mockGateway.payments.refund).toHaveBeenCalledTimes(1);
  });

  test("leaves every other payment alone", async () => {
    await expect(service.refundVerificationFromWebhook({ ...entity, amount: 8500 })).resolves.toBe(false);
    mockGateway.orders.fetch.mockResolvedValue({ ...VERIFY_ORDER, notes: {} });
    await expect(service.refundVerificationFromWebhook(entity)).resolves.toBe(false);
    expect(mockGateway.payments.refund).not.toHaveBeenCalled();
  });
});

describe("confirmCardVerificationSchema", () => {
  const { confirmCardVerificationSchema } = require("../src/middleware/validators/payment.validators");

  test("accepts Razorpay ids and rejects any card details", () => {
    expect(confirmCardVerificationSchema.safeParse(CONFIRM).success).toBe(true);
    expect(confirmCardVerificationSchema.safeParse({ ...CONFIRM, cvv: "123" }).success).toBe(false);
  });
});
