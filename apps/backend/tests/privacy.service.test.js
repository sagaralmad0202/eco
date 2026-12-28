const bcrypt = require("bcryptjs");
const { verifyPassword } = require("../src/utils/password");

// ---- Mocks ----

const mockPrisma = {
  user: { findUnique: jest.fn(), update: jest.fn() },
  consent: { findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
  order: { count: jest.fn(), updateMany: jest.fn() },
  review: { findMany: jest.fn(), deleteMany: jest.fn() },
  refreshToken: { deleteMany: jest.fn() },
  passwordResetToken: { deleteMany: jest.fn() },
  emailVerificationToken: { deleteMany: jest.fn() },
  oAuthExchangeCode: { deleteMany: jest.fn() },
  oAuthAccount: { deleteMany: jest.fn() },
  address: { deleteMany: jest.fn() },
  cart: { deleteMany: jest.fn() },
  wishlist: { deleteMany: jest.fn() },
  contactMessage: { deleteMany: jest.fn() },
  idempotencyKey: { deleteMany: jest.fn() },
  notification: { deleteMany: jest.fn() },
  notificationPreference: { deleteMany: jest.fn() },
  $transaction: jest.fn(),
};

jest.mock("../src/lib/prisma", () => mockPrisma);
jest.mock("../src/lib/storage", () => ({ deleteObject: jest.fn().mockResolvedValue() }));
jest.mock("../src/lib/logger", () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));
jest.mock("../src/lib/cache", () => ({
  del: jest.fn().mockResolvedValue(),
  delPattern: jest.fn().mockResolvedValue(),
  cacheKeys: jest.requireActual("../src/lib/cache/cacheKeys").cacheKeys,
}));

const cache = require("../src/lib/cache");
const { deleteObject } = require("../src/lib/storage");
const privacyService = require("../src/services/privacy.service");
const { PRIVACY_NOTICE_VERSION, signupConsents } = require("../src/config/privacy.constants");
const { deleteAccountSchema, updatePrivacySchema } = require("../src/middleware/validators/privacy.validators");
const { registerSchema } = require("../src/middleware/validators/auth.validators");

const USER_ID = "aabbccdd-1111-2222-3333-444444444444";
const AGREED = new Date("2026-11-29T10:00:00.000Z");
const PASSWORD = "correct-pass1";
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);

beforeEach(() => {
  jest.clearAllMocks();
  // Batch transactions: run nothing, just record the operations they were given.
  mockPrisma.$transaction.mockImplementation(async (ops) => ops);
});

// ============================================================
// Sign-up consent
// ============================================================

describe("registerSchema consent", () => {
  const base = { email: "a@b.com", password: "abcd1234" };

  it("rejects sign-up without the privacy notice and 18+ confirmation", () => {
    const result = registerSchema.safeParse(base);
    expect(result.success).toBe(false);
    const messages = result.error.issues.map((issue) => issue.message);
    expect(messages).toContain("Accept the privacy notice to create an account");
    expect(messages).toContain("You must be 18 or older to create an account");
  });

  it("does not accept a string in place of true", () => {
    const result = registerSchema.safeParse({ ...base, acceptPrivacy: "true", confirmAdult: true });
    expect(result.success).toBe(false);
  });

  it("defaults marketing to off", () => {
    const result = registerSchema.safeParse({ ...base, acceptPrivacy: true, confirmAdult: true });
    expect(result.success).toBe(true);
    expect(result.data.marketingOptIn).toBe(false);
  });
});

describe("signupConsents", () => {
  it("records the notice only, unless marketing was ticked", () => {
    expect(signupConsents({ source: "signup", at: AGREED })).toEqual([
      { purpose: "ACCOUNT", noticeVersion: PRIVACY_NOTICE_VERSION, source: "signup", grantedAt: AGREED },
    ]);
    const withMarketing = signupConsents({ marketing: true, source: "signup", at: AGREED });
    expect(withMarketing.map((row) => row.purpose)).toEqual(["ACCOUNT", "MARKETING"]);
  });
});

// ============================================================
// Settings
// ============================================================

describe("getPrivacySettings", () => {
  it("reports the current consents and whether deletion needs a password", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      ageConfirmedAt: AGREED,
      consents: [
        { purpose: "MARKETING", noticeVersion: PRIVACY_NOTICE_VERSION, grantedAt: AGREED, withdrawnAt: new Date("2026-11-30T00:00:00.000Z") },
        { purpose: "ACCOUNT", noticeVersion: PRIVACY_NOTICE_VERSION, grantedAt: AGREED, withdrawnAt: null },
      ],
      _count: { oauthAccounts: 0 },
    });

    const settings = await privacyService.getPrivacySettings(USER_ID);

    expect(settings.account).toEqual({ agreedAt: AGREED.toISOString(), noticeVersion: PRIVACY_NOTICE_VERSION, isCurrent: true });
    expect(settings.marketing).toEqual({ granted: false, updatedAt: "2026-11-30T00:00:00.000Z" });
    expect(settings.deletionNeedsPassword).toBe(true);
  });

  it("returns account: null for customers who signed up before consent was recorded", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ageConfirmedAt: null, consents: [], _count: { oauthAccounts: 1 } });
    const settings = await privacyService.getPrivacySettings(USER_ID);
    expect(settings.account).toBeNull();
    expect(settings.marketing.granted).toBe(false);
    expect(settings.deletionNeedsPassword).toBe(false);
  });
});

describe("setMarketingConsent", () => {
  beforeEach(() => {
    mockPrisma.user.findUnique.mockResolvedValue({ ageConfirmedAt: null, consents: [], _count: { oauthAccounts: 0 } });
  });

  it("adds a consent row when marketing is switched on", async () => {
    mockPrisma.consent.findFirst.mockResolvedValue(null);
    await privacyService.setMarketingConsent(USER_ID, true);
    expect(mockPrisma.consent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: USER_ID, purpose: "MARKETING", source: "settings" }),
    });
  });

  it("does not duplicate a consent that is already on", async () => {
    mockPrisma.consent.findFirst.mockResolvedValue({ id: "c1" });
    await privacyService.setMarketingConsent(USER_ID, true);
    expect(mockPrisma.consent.create).not.toHaveBeenCalled();
  });

  it("withdraws by stamping the open row, keeping the history", async () => {
    await privacyService.setMarketingConsent(USER_ID, false);
    expect(mockPrisma.consent.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, purpose: "MARKETING", withdrawnAt: null },
      data: { withdrawnAt: expect.any(Date) },
    });
  });
});

// ============================================================
// Export
// ============================================================

describe("exportUserData", () => {
  it("never selects secrets and shapes the sections", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      email: "a@b.com",
      fullName: "Asha",
      dateOfBirth: new Date("1997-05-02T00:00:00.000Z"),
      oauthAccounts: [],
      consents: [],
      addresses: [],
      orders: [],
      reviews: [{ rating: 5, title: null, comment: "Nice", createdAt: AGREED, product: { name: "Linen Shirt", slug: "linen-shirt" } }],
      wishlist: [{ createdAt: AGREED, product: { name: "Tote", slug: "tote" } }],
      cart: { items: [{ quantity: 2, variant: { sku: "SKU1", title: "M", product: { name: "Tee" } } }] },
      contactMessages: [],
    });

    const data = await privacyService.exportUserData(USER_ID);

    const select = mockPrisma.user.findUnique.mock.calls[0][0].select;
    expect(select.passwordHash).toBeUndefined();
    expect(select.orders.select.payments.select.rawPayload).toBeUndefined();
    expect(select.orders.select.payments.select.signature).toBeUndefined();
    expect(data.profile.dateOfBirth).toBe("1997-05-02");
    expect(data.wishlist).toEqual([{ product: { name: "Tote", slug: "tote" }, addedAt: AGREED }]);
    expect(data.cart).toEqual([{ product: "Tee", variant: "M", sku: "SKU1", quantity: 2 }]);
    expect(data.privacyNoticeVersion).toBe(PRIVACY_NOTICE_VERSION);
  });
});

// ============================================================
// Deletion
// ============================================================

describe("deleteAccount", () => {
  const passwordUser = (overrides = {}) => ({
    email: "a@b.com",
    passwordHash: PASSWORD_HASH,
    avatarUrl: "https://storage.example.com/images/avatars/u1.webp",
    isActive: true,
    deletedAt: null,
    _count: { oauthAccounts: 0 },
    ...overrides,
  });

  beforeEach(() => {
    mockPrisma.order.count.mockResolvedValue(0);
    mockPrisma.review.findMany.mockResolvedValue([{ productId: "p1", product: { slug: "linen-shirt" } }]);
  });

  it("asks for the password on accounts without a social sign-in", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser());
    await expect(privacyService.deleteAccount(USER_ID, {})).rejects.toMatchObject({ statusCode: 400 });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a wrong password with 403, not 401", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser());
    await expect(privacyService.deleteAccount(USER_ID, { password: "wrong-pass1" })).rejects.toMatchObject({ statusCode: 403 });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("waits while an order is still in progress", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser());
    mockPrisma.order.count.mockResolvedValue(1);
    await expect(privacyService.deleteAccount(USER_ID, { password: PASSWORD })).rejects.toMatchObject({ statusCode: 409 });
    expect(mockPrisma.order.count).toHaveBeenCalledWith({
      where: { userId: USER_ID, status: { in: ["PENDING", "CONFIRMED", "PACKED", "SHIPPED"] } },
    });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("lets social sign-in accounts delete without a password", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser({ _count: { oauthAccounts: 1 } }));
    await expect(privacyService.deleteAccount(USER_ID, {})).resolves.toHaveProperty("deletedAt");
  });

  it("lets an admin delete without the password, but never another admin", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser({ isActive: false }));
    await expect(privacyService.deleteAccount(USER_ID, { adminId: "a1" })).resolves.toHaveProperty("deletedAt");
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser({ role: "ADMIN" }));
    await expect(privacyService.deleteAccount(USER_ID, { adminId: "a1" })).rejects.toMatchObject({ statusCode: 409 });
  });

  it("erases personal data in one transaction and keeps an anonymised stub", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser());

    await privacyService.deleteAccount(USER_ID, { password: PASSWORD });

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockPrisma.$transaction.mock.calls[0][0]).toHaveLength(16);
    for (const model of ["refreshToken", "oAuthAccount", "address", "cart", "wishlist", "review", "idempotencyKey", "notification", "notificationPreference"]) {
      expect(mockPrisma[model].deleteMany).toHaveBeenCalledWith({ where: { userId: USER_ID } });
    }
    expect(mockPrisma.contactMessage.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ userId: USER_ID }, { email: "a@b.com" }] },
    });
    expect(mockPrisma.order.updateMany).toHaveBeenCalledWith({ where: { userId: USER_ID }, data: { shippingPhone: "" } });

    const { data } = mockPrisma.user.update.mock.calls[0][0];
    expect(data).toMatchObject({
      email: `deleted-${USER_ID}@deleted.invalid`,
      fullName: "Deleted customer",
      phone: null,
      avatarUrl: null,
      isActive: false,
      deletedAt: expect.any(Date),
    });
    expect(data.passwordHash).not.toBe(PASSWORD_HASH);
    expect(await verifyPassword(PASSWORD, data.passwordHash)).toBe(false);
  });

  it("removes the uploaded photo and clears cached copies", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser());
    await privacyService.deleteAccount(USER_ID, { password: PASSWORD });

    expect(deleteObject).toHaveBeenCalledWith("avatars/u1.webp");
    expect(cache.del).toHaveBeenCalledWith(`cache:user:profile:${USER_ID}`);
    expect(cache.del).toHaveBeenCalledWith("cache:review:summary:p1");
    expect(cache.delPattern).toHaveBeenCalledWith("cache:products:list:*");
  });

  it("treats an already deleted account as not found", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(passwordUser({ isActive: false, deletedAt: AGREED }));
    await expect(privacyService.deleteAccount(USER_ID, { password: PASSWORD })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("privacy validators", () => {
  it("requires typing DELETE exactly", () => {
    expect(deleteAccountSchema.safeParse({ confirm: "delete" }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ confirm: "DELETE" }).success).toBe(true);
  });

  it("requires a boolean marketing choice", () => {
    expect(updatePrivacySchema.safeParse({ marketing: "yes" }).success).toBe(false);
    expect(updatePrivacySchema.safeParse({ marketing: false }).success).toBe(true);
  });
});
