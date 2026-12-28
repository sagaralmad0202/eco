const { createProductSchema } = require("../src/middleware/validators/product.validators");

const product = (variant) => ({
  name: "Ivory Cotton Crew Neck T-Shirt",
  slug: "ivory-cotton-crew-neck-t-shirt",
  categoryId: "0b6f2a61-3c55-4b8e-9a1e-2f4d5c6b7a81",
  variants: [{ sku: "IVORY-TEE-S", price: 499, ...variant }],
});

test("a product takes no endless lists", () => {
  const sizeChart = (values) => ({ basis: "garment", unit: "cm", columns: ["Chest"], rows: [{ size: "S", values }] });
  const accepts = (extra) => createProductSchema.safeParse({ ...product({}), ...extra }).success;
  expect(accepts({ sizeChart: sizeChart(Array(12).fill(90)) })).toBe(true);
  expect(accepts({ sizeChart: sizeChart(Array(13).fill(90)) })).toBe(false);
  expect(accepts({ attributes: { features: Array(30).fill("Pockets") } })).toBe(true);
  expect(accepts({ attributes: { features: Array(31).fill("Pockets") } })).toBe(false);
});

describe("createProductSchema: original price (MRP)", () => {
  test("is optional, and accepted when above the selling price", () => {
    expect(createProductSchema.safeParse(product({})).success).toBe(true);
    const parsed = createProductSchema.parse(product({ compareAtPrice: "1299" }));
    expect(parsed.variants[0]).toMatchObject({ price: 499, compareAtPrice: 1299 });
  });

  test.each([499, 399])("is refused at %s, not above the selling price of 499", (compareAtPrice) => {
    const result = createProductSchema.safeParse(product({ compareAtPrice }));
    expect(result.success).toBe(false);
    expect(result.error.issues[0]).toMatchObject({
      path: ["variants", 0, "compareAtPrice"],
      message: "Original price (MRP) must be higher than the selling price",
    });
  });
});
