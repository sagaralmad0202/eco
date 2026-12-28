const {
  addItemSchema,
  listWishlistSchema,
  productIdParamSchema,
} = require("../src/middleware/validators/wishlist.validators");

const PRODUCT_ID = "57e0d023-87fe-4c40-98c4-4b6f93ab1831";

describe("wishlist validators", () => {
  test("accepts a product UUID", () => {
    expect(addItemSchema.parse({ productId: PRODUCT_ID })).toEqual({
      productId: PRODUCT_ID,
    });
    expect(productIdParamSchema.parse({ productId: PRODUCT_ID })).toEqual({
      productId: PRODUCT_ID,
    });
  });

  test.each(["", "not-a-uuid", "57e0d023"])(
    "rejects invalid product id %p",
    (productId) => {
      expect(() => addItemSchema.parse({ productId })).toThrow();
      expect(() => productIdParamSchema.parse({ productId })).toThrow();
    },
  );

  test("returns the whole list unless a page is asked for", () => {
    expect(listWishlistSchema.parse({})).toEqual({});
    expect(listWishlistSchema.parse({ page: "2" })).toEqual({ page: 2, limit: 20 });
    expect(listWishlistSchema.parse({ limit: "5" })).toEqual({ page: 1, limit: 5 });
  });

  test.each([{ page: "0" }, { page: "x" }, { limit: "0" }, { limit: "51" }, { page: "1.5" }])(
    "rejects the page %p",
    (query) => {
      expect(() => listWishlistSchema.parse(query)).toThrow();
    },
  );
});
