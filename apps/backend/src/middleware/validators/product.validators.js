const { z } = require("zod");
const {
  COLOR_FAMILY_IDS,
  SIZE_SYSTEM_IDS,
  PATTERNS,
  OCCASIONS,
  ATTRIBUTE_FILTER_KEYS,
} = require("../../config/catalogue.constants");

// Comma-separated lists arrive as one string ("navy,black").
const csv = z.string().trim().max(500).optional();
const bool = z
  .enum(["true", "false"])
  .transform((v) => v === "true")
  .optional();

// Query params arrive as strings, so every numeric field is coerced.
// No default price bounds: opening Shop must include the full price range.
const listProductsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    // Capped at 50 on purpose: without a ceiling, "?limit=999999" becomes a
    // free denial-of-service against your own database.
    limit: z.coerce.number().int().min(1).max(50).default(12),
    search: z.string().trim().min(1).max(100).optional(),
    // Department, category or product type slugs; each includes its subtree.
    category: csv,
    categories: csv,
    department: csv,
    // new-arrivals | sale | festive | wedding | office-wear | maternity
    collection: csv,
    brand: csv,
    brands: csv,
    // Colour family ids (navy, black) or known shade names.
    color: csv,
    colors: csv,
    // "ALPHA:M", "WAIST_INSEAM:W32/L30", or a bare label matched exactly.
    size: csv,
    sizes: csv,
    waist: csv,
    inseam: csv,
    fabric: csv,
    fabrics: csv,
    pattern: csv,
    patterns: csv,
    occasion: csv,
    occasions: csv,
    minPrice: z.coerce.number().nonnegative().optional(),
    maxPrice: z.coerce.number().nonnegative().optional(),
    // Minimum saving in percent, from the same variant's MRP and price.
    minDiscount: z.coerce.number().int().min(1).max(95).optional(),
    // Defaults to relevance when searching and newest otherwise.
    sort: z
      .enum([
        "relevance",
        "newest",
        "oldest",
        "price_asc",
        "price_desc",
        "discount_desc",
        "name_asc",
        "name_desc",
      ])
      .optional(),
    inStock: bool,
    featured: bool,
    // Category attribute filters (bagType, kurtaShape, rise, ...), each a
    // comma-separated list of values: ?bagType=tote,backpack&closure=zip
    ...Object.fromEntries(ATTRIBUTE_FILTER_KEYS.map((key) => [key, csv])),
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    message: "minPrice must not be greater than maxPrice",
    path: ["minPrice"],
  });

// Typeahead: the words typed so far and how many products to suggest.
const suggestionsSchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(10).default(6),
});

const slugParamSchema = z.object({
  slug: z.string().trim().min(1),
});

const money = z.coerce.number().positive().max(10_000_000);

const variantFields = z.object({
  sku: z.string().trim().min(1).max(64),
  title: z.string().trim().max(120).optional(),
  price: money,
  // Original price (MRP), needed for any discount claim. Must be above price.
  compareAtPrice: money.optional(),
  stock: z.coerce.number().int().min(0).default(0),
  size: z.string().trim().max(40).optional(),
  sizeSystem: z.enum(SIZE_SYSTEM_IDS).optional(),
  waist: z.coerce.number().int().min(10).max(70).optional(),
  inseam: z.coerce.number().int().min(10).max(45).optional(),
  colorName: z.string().trim().max(60).optional(),
  colorFamily: z.enum(COLOR_FAMILY_IDS).optional(),
  secondaryColorFamilies: z.array(z.enum(COLOR_FAMILY_IDS)).max(4).optional(),
});

const variantSchema = variantFields
  // The database enforces this too (product_variants_original_above_price).
  .refine((v) => v.compareAtPrice === undefined || v.compareAtPrice > v.price, {
    message: "Original price (MRP) must be higher than the selling price",
    path: ["compareAtPrice"],
  });

const createProductSchema = z.object({
  name: z.string().trim().min(1).max(160),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lower-case words separated by hyphens"),
  description: z.string().trim().max(5000).optional(),
  brand: z.string().trim().max(80).optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  // The style's one primary product type, plus any extra listings
  // (a unisex hoodie under both Women and Men).
  categoryId: z.string().uuid(),
  listedInCategoryIds: z.array(z.string().uuid()).max(5).optional(),
  fabric: z.string().trim().toLowerCase().max(40).optional(),
  fibreComposition: z.string().trim().max(200).optional(),
  patterns: z.array(z.enum(PATTERNS)).max(4).optional(),
  occasions: z.array(z.enum(OCCASIONS)).max(7).optional(),
  attributes: z
    .record(z.string().max(40), z.union([z.string().max(80), z.boolean(), z.number(), z.array(z.string().max(80)).max(30)]))
    .optional(),
  careInstructions: z.string().trim().max(1000).optional(),
  sizeChart: z
    .object({
      basis: z.enum(["garment", "body"]),
      unit: z.enum(["cm", "in"]),
      columns: z.array(z.string().max(40)).min(1).max(12),
      rows: z.array(z.object({ size: z.string().max(40), values: z.array(z.union([z.number(), z.string().max(20), z.null()])).max(12) })).max(40),
    })
    .optional(),
  variants: z.array(variantSchema).min(1).max(200),
  images: z
    .array(
      z.union([
        z.string().min(1),
        z.object({
          url: z.string().min(1),
          alt: z.string().max(200).optional(),
          position: z.number().int().min(0).optional(),
          colorName: z.string().max(60).optional(),
        }),
      ]),
    )
    .max(20)
    .optional(),
});

// A photo the upload endpoint returned.
const imageUrl = z.string().url().max(500).regex(/^https?:/i, "Use a web address");

module.exports = {
  listProductsSchema,
  suggestionsSchema,
  slugParamSchema,
  createProductSchema,
  variantFields,
  imageUrl,
};
