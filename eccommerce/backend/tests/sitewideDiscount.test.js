const { Prisma } = require("@prisma/client");
const { planMarkdown } = require("../scripts/applySitewideDiscount");

const Decimal = Prisma.Decimal;
const variant = (sku, price, extra = {}) => ({
  id: `id-${sku}`,
  sku,
  price: new Decimal(price),
  compareAtPrice: null,
  isActive: true,
  product: { isActive: true },
  ...extra,
});

describe("planMarkdown", () => {
  test("moves today's price to compareAtPrice and takes 20% off, rounded down to whole rupees", () => {
    expect(planMarkdown([variant("SHIRT-M", "999.00"), variant("TEE-S", "1350.00")], 20)).toEqual([
      { id: "id-SHIRT-M", sku: "SHIRT-M", was: "999.00", now: "799.00" },
      { id: "id-TEE-S", sku: "TEE-S", was: "1350.00", now: "1080.00" },
    ]);
  });

  test("never advertises less than the stated percentage", () => {
    for (const price of ["499.00", "749.00", "999.00", "1249.50", "2999.00"]) {
      const [change] = planMarkdown([variant("X", price)], 20);
      const off = new Decimal(change.was).sub(change.now).div(change.was).mul(100);
      expect(off.greaterThanOrEqualTo(20)).toBe(true);
    }
  });

  test("skips variants that already show a was-price, so a second run cannot stack discounts", () => {
    const already = variant("SALE", "799.00", { compareAtPrice: new Decimal("999.00") });
    expect(planMarkdown([already], 20)).toEqual([]);
  });

  test("skips inactive variants and products", () => {
    expect(
      planMarkdown([variant("OFF", "999.00", { isActive: false }), variant("RETIRED", "999.00", { product: { isActive: false } })], 20),
    ).toEqual([]);
  });

  test("rejects rates outside 1-90%", () => {
    expect(() => planMarkdown([], 0)).toThrow(RangeError);
    expect(() => planMarkdown([], 95)).toThrow(RangeError);
    expect(() => planMarkdown([], 12.5)).toThrow(RangeError);
  });
});
