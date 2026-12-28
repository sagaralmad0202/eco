const { z } = require("zod");
const { phone } = require("./user.validators");
const { variantFields, imageUrl } = require("./product.validators");

const page = z.coerce.number().int().min(1).default(1);
const limit = z.coerce.number().int().min(1).max(100).default(20);
const q = z
  .string()
  .trim()
  .max(100)
  .transform((value) => value || undefined)
  .optional();
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-23")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  }, "That is not a real date");

const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"];
const orderStatus = z.enum(ORDER_STATUSES);

const idParam = z.object({ id: z.string().uuid() });

const datesInOrder = (v) => !v.from || !v.to || v.from <= v.to;
const datesMessage = { message: "The start date must be before the end date", path: ["from"] };

const listOrders = z
  .object({
    page,
    limit,
    q,
    from: day.optional(),
    to: day.optional(),
    // One or more statuses: ?status=CANCELLED,RETURNED
    status: z
      .string()
      .transform((value) => value.split(",").filter(Boolean))
      .pipe(z.array(orderStatus).max(ORDER_STATUSES.length))
      .optional(),
    sort: z.enum(["newest", "oldest", "total_desc", "total_asc"]).default("newest"),
  })
  .refine(datesInOrder, datesMessage);

// `from` is the status the admin saw, so a change made meanwhile is noticed.
const changeStatus = z.object({ from: orderStatus, to: orderStatus });

const notTooLong = (v) => !v.from || !v.to || Date.parse(v.to) - Date.parse(v.from) <= 5 * 366 * 86_400_000;
const tooLongMessage = { message: "Choose five years or less", path: ["from"] };

const setDelivery = z
  .object({ from: day, to: day })
  .refine(datesInOrder, { message: "The first day must be before the last day", path: ["from"] })
  .refine((v) => Date.parse(v.to) - Date.parse(v.from) <= 60 * 86_400_000, {
    message: "Choose 60 days or less",
    path: ["to"],
  });

const report = z
  .object({ from: day, to: day })
  .refine(datesInOrder, datesMessage)
  .refine(notTooLong, tooLongMessage);

// The last hour, six hours or day, see services/admin/performance.service.js.
const performance = z.object({
  minutes: z
    .enum(["60", "360", "1440"])
    .default("60")
    .transform(Number),
});

const choice = z
  .string()
  .trim()
  .max(120)
  .transform((value) => value || undefined)
  .optional();
// The dashboard opens on the last 30 days.
const dashboard = z
  .object({ from: day.optional(), to: day.optional(), category: choice, state: choice, method: choice })
  .refine((v) => Boolean(v.from) === Boolean(v.to), { message: "Choose both dates", path: ["from"] })
  .refine(datesInOrder, datesMessage)
  .refine(notTooLong, tooLongMessage);

const listPayments = z
  .object({
    page,
    limit,
    q,
    from: day.optional(),
    to: day.optional(),
    status: z.enum(["PENDING", "PAID", "FAILED", "REFUNDED", "CHECK"]).optional(),
    method: choice,
    sort: z.enum(["newest", "oldest", "amount_desc", "amount_asc"]).default("newest"),
  })
  .refine(datesInOrder, datesMessage);

const listStock = z.object({
  page,
  limit,
  q,
  level: z.enum(["out", "low", "ok"]).optional(),
  sort: z.enum(["stock_asc", "stock_desc", "name_asc"]).default("stock_asc"),
});
// previousStock is the number the admin saw, so a sale meanwhile is noticed.
const setStock = z.object({
  stock: z.number().int().min(0).max(1_000_000),
  previousStock: z.number().int(),
});

const createCategory = z.object({
  name: z.string().trim().min(1).max(80),
  parentId: z.string().uuid().nullable().default(null),
  isActive: z.boolean().default(true),
});
const updateCategory = z
  .object({ name: z.string().trim().min(1).max(80).optional(), isActive: z.boolean().optional() })
  .refine((v) => v.name !== undefined || v.isActive !== undefined, "Nothing to change");

const messageStatus = z.enum(["NEW", "READ", "RESOLVED"]);
const listMessages = z.object({ page, limit, q, status: messageStatus.optional() });
const setMessageStatus = z.object({ status: messageStatus });

const listProducts = z.object({
  page,
  limit,
  q,
  category: z.string().trim().max(120).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  stock: z.enum(["low", "out"]).optional(),
  sort: z.enum(["newest", "updated", "name_asc", "name_desc"]).default("newest"),
});

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable();

const updateProduct = z
  .object({
    name: z.string().trim().min(1).max(160),
    description: optionalText(5000),
    brand: optionalText(80),
    fabric: optionalText(40),
    fibreComposition: optionalText(200),
    careInstructions: optionalText(1000),
    categoryId: z.string().uuid(),
    isActive: z.boolean(),
    isFeatured: z.boolean(),
    variants: z
      .array(
        variantFields
          .extend({
            id: z.string().uuid().optional(),
            isActive: z.boolean().default(true),
            previousStock: z.number().int().optional(),
          })
          .refine((v) => v.compareAtPrice === undefined || v.compareAtPrice > v.price, {
            message: "Original price (MRP) must be higher than the selling price",
            path: ["compareAtPrice"],
          })
          .refine((v) => !v.id || v.previousStock !== undefined, {
            message: "previousStock is required",
            path: ["previousStock"],
          }),
      )
      .min(1)
      .max(200),
    images: z
      .array(
        z
          .object({
            id: z.string().uuid().optional(),
            url: imageUrl.optional(),
            colorName: z.string().trim().max(60).nullish(),
          })
          .refine((i) => i.id || i.url, { message: "Choose a photo", path: ["url"] }),
      )
      .max(20),
  });

const setActive = z.object({ isActive: z.boolean() });

const listCustomers = z.object({
  page,
  limit,
  q,
  sort: z.enum(["newest", "oldest", "name_asc", "orders_desc"]).default("newest"),
});

const updateCustomer = z
  .object({ fullName: z.string().trim().min(2, "Enter the full name").max(100).optional(), phone, isActive: z.boolean().optional() })
  .transform((v) => Object.fromEntries(Object.entries(v).filter(([, value]) => value !== undefined)))
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");

const listCoupons = z.object({ page, limit, q });

const amount = z.coerce.number().positive("Enter an amount above 0").max(10_000_000);
const optionalAmount = z.union([z.null(), amount]).default(null);
const optionalMoment = z.union([z.null(), z.string().datetime({ offset: true }).pipe(z.coerce.date())]).default(null);
const couponFields = z.object({
  discountType: z.enum(["PERCENT", "FIXED"]),
  value: amount,
  minOrderTotal: optionalAmount,
  maxDiscount: optionalAmount,
  usageLimit: z.union([z.null(), z.number().int().min(1).max(10_000_000)]).default(null),
  startsAt: optionalMoment,
  expiresAt: optionalMoment,
  isActive: z.boolean().default(true),
  autoApply: z.boolean().default(false),
});
const couponRules = (schema) =>
  schema
    .refine((c) => c.discountType !== "PERCENT" || c.value <= 100, {
      message: "A percentage cannot be above 100",
      path: ["value"],
    })
    .refine((c) => !c.startsAt || !c.expiresAt || c.startsAt < c.expiresAt, {
      message: "The end must be after the start",
      path: ["expiresAt"],
    });
const createCoupon = couponRules(
  couponFields.extend({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,50}$/, "Use 3 to 50 letters, numbers, - or _"),
  }),
);
const updateCoupon = couponRules(couponFields);

const listReviews = z.object({ page, limit, q, rating: z.coerce.number().int().min(1).max(5).optional() });

// The conversation so far, the newest message last. The page keeps it.
const askAssistant = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(20)
    .refine((list) => list.at(-1).role === "user", "The last message must be a question"),
  page: z.string().max(200).optional(),
});

module.exports = {
  askAssistant,
  idParam,
  listOrders,
  changeStatus,
  setDelivery,
  report,
  performance,
  dashboard,
  listPayments,
  listStock,
  setStock,
  createCategory,
  updateCategory,
  listMessages,
  setMessageStatus,
  listProducts,
  updateProduct,
  setActive,
  listCustomers,
  updateCustomer,
  listCoupons,
  createCoupon,
  updateCoupon,
  listReviews,
};
