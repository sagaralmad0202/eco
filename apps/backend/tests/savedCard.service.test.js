const mockGateway = {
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
    // Fields Razorpay may add must never leak through.
    name: "Should Not Leak",
  },
};

beforeEach(() => jest.clearAllMocks());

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
