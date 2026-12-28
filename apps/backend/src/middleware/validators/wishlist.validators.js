const { z } = require("zod");

// The PRODUCT, not a variant — a wishlist saves the thing, and the size is
// chosen at purchase time.
const addItemSchema = z.object({
  productId: z.string().uuid("Not a valid product id"),
});

const productIdParamSchema = z.object({
  productId: z.string().uuid("Not a valid product id"),
});

// Without either of them the whole list is returned, as before.
const listWishlistSchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  })
  .transform(({ page, limit }) => (page || limit ? { page: page ?? 1, limit: limit ?? 20 } : {}));

module.exports = { addItemSchema, listWishlistSchema, productIdParamSchema };
