const { Prisma } = require("@prisma/client");

const Decimal = Prisma.Decimal;

const mockPrisma = { coupon: { findMany: jest.fn(), findUnique: jest.fn() } };
jest.mock("../src/lib/prisma", () => mockPrisma);

const { bestAutoOffer, chooseDiscount, serialiseOffer } = require("../src/services/offer.service");

function coupon(code, overrides = {}) {
  return {
    id: `id-${code}`,
    code,
    discountType: "FIXED",
    value: new Decimal("250.00"),
    minOrderTotal: null,
    maxDiscount: null,
    usageLimit: null,
    usedCount: 0,
    startsAt: null,
    expiresAt: null,
    isActive: true,
    autoApply: true,
    ...overrides,
  };
}

beforeEach(() => jest.clearAllMocks());

describe("bestAutoOffer", () => {
  test("asks only for active automatic coupons that are live and whose minimum the subtotal meets", async () => {
    mockPrisma.coupon.findMany.mockResolvedValue([]);
    const now = new Date("2026-12-03T18:00:00.000Z");

    await bestAutoOffer("799.00", { now });

    const { where } = mockPrisma.coupon.findMany.mock.calls[0][0];
    expect(where.isActive).toBe(true);
    expect(where.autoApply).toBe(true);
    expect(where.AND).toEqual([
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      { OR: [{ minOrderTotal: null }, { minOrderTotal: { lte: new Decimal("799.00") } }] },
    ]);
  });

  test("picks the largest discount for this subtotal", async () => {
    mockPrisma.coupon.findMany.mockResolvedValue([
      coupon("FLAT100", { value: new Decimal("100.00") }),
      coupon("TEN", { discountType: "PERCENT", value: new Decimal("10.00") }),
      coupon("FLAT250"),
    ]);

    const best = await bestAutoOffer("1999.00");

    expect(best.coupon.code).toBe("FLAT250");
    expect(serialiseOffer(best)).toEqual({ code: "FLAT250", discount: "250.00" });
  });

  test("applies a percent coupon's cap", async () => {
    mockPrisma.coupon.findMany.mockResolvedValue([
      coupon("TWENTY", { discountType: "PERCENT", value: new Decimal("20.00"), maxDiscount: new Decimal("150.00") }),
    ]);

    expect(serialiseOffer(await bestAutoOffer("1000.00"))).toEqual({ code: "TWENTY", discount: "150.00" });
  });

  test("never takes off more than the subtotal", async () => {
    mockPrisma.coupon.findMany.mockResolvedValue([coupon("FLAT250")]);

    expect(serialiseOffer(await bestAutoOffer("199.00"))).toEqual({ code: "FLAT250", discount: "199.00" });
  });

  test("skips coupons with no uses left", async () => {
    mockPrisma.coupon.findMany.mockResolvedValue([coupon("GONE", { usageLimit: 5, usedCount: 5 })]);

    expect(await bestAutoOffer("999.00")).toBeNull();
  });

  test("breaks a tie by code so the choice is stable", async () => {
    mockPrisma.coupon.findMany.mockResolvedValue([coupon("ZED"), coupon("ALPHA")]);

    expect((await bestAutoOffer("999.00")).coupon.code).toBe("ALPHA");
  });

  test("does not query for an empty cart", async () => {
    expect(await bestAutoOffer("0.00")).toBeNull();
    expect(mockPrisma.coupon.findMany).not.toHaveBeenCalled();
  });

  test("serialises no offer as null", () => {
    expect(serialiseOffer(null)).toBeNull();
  });
});

describe("chooseDiscount", () => {
  const now = new Date("2026-12-03T18:00:00.000Z");
  const typed = (overrides) => coupon("SAVE10", { autoApply: false, discountType: "PERCENT", value: new Decimal("10.00"), ...overrides });
  beforeEach(() => mockPrisma.coupon.findMany.mockResolvedValue([]));

  test("gives the typed code's discount, or nothing when there is no code and no offer", async () => {
    mockPrisma.coupon.findUnique.mockResolvedValue(typed());

    const chosen = await chooseDiscount("200.00", { couponCode: "SAVE10", now });

    expect(serialiseOffer(chosen)).toEqual({ code: "SAVE10", discount: "20.00" });
    expect(chosen.isAutomatic).toBe(false);
    expect(await chooseDiscount("200.00", { now })).toBeNull();
  });

  test("gives the automatic offer when that takes off more", async () => {
    mockPrisma.coupon.findUnique.mockResolvedValue(typed());
    mockPrisma.coupon.findMany.mockResolvedValue([coupon("FLAT50", { value: new Decimal("50.00") })]);

    const chosen = await chooseDiscount("200.00", { couponCode: "SAVE10", now });

    expect(serialiseOffer(chosen)).toEqual({ code: "FLAT50", discount: "50.00" });
    expect(chosen.isAutomatic).toBe(true);
  });

  test.each([
    ["does not exist", null, "Coupon is invalid or inactive"],
    ["is switched off", typed({ isActive: false }), "Coupon is invalid or inactive"],
    ["has not started", typed({ startsAt: new Date("2026-12-04T00:00:00.000Z") }), "Coupon is not active yet"],
    ["has ended", typed({ expiresAt: now }), "Coupon has expired"],
    ["is used up", typed({ usageLimit: 3, usedCount: 3 }), "Coupon usage limit has been reached"],
    ["needs a larger order", typed({ minOrderTotal: new Decimal("500.00") }), "Coupon requires a minimum subtotal of 500.00"],
  ])("refuses a code that %s, even when there is an automatic offer", async (_why, found, message) => {
    mockPrisma.coupon.findUnique.mockResolvedValue(found);
    mockPrisma.coupon.findMany.mockResolvedValue([coupon("FLAT50")]);

    await expect(chooseDiscount("200.00", { couponCode: "SAVE10", now })).rejects.toMatchObject({ statusCode: 400, message });
  });
});
