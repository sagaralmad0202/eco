const { Prisma } = require("@prisma/client");

const Decimal = Prisma.Decimal;

const mockPrisma = { coupon: { findMany: jest.fn() } };
jest.mock("../src/lib/prisma", () => mockPrisma);

const { bestAutoOffer, serialiseOffer } = require("../src/services/offer.service");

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
