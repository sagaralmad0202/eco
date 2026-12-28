const { z } = require("zod");

const text = (max) => z.string().trim().min(1).max(max);
// The page sends an empty value for "all".
const optional = (schema) => z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const EVENT_TYPES = ["CACHE_HIT", "CACHE_MISS", "CACHE_SET", "CACHE_DELETE", "CACHE_INVALIDATE", "CACHE_ERROR"];

module.exports = {
  keyParam: z.object({ key: text(500) }),

  recentEvents: z.object({
    limit: z.coerce.number().int().min(1).max(200).default(100),
    type: optional(z.enum(EVENT_TYPES)),
    keyPattern: optional(text(200)),
  }),

  listKeys: z.object({
    pattern: optional(text(200)).transform((value) => value ?? "cache:*"),
    cursor: optional(z.string().regex(/^\d{1,20}$/)).transform((value) => value ?? "0"),
    limit: z.coerce.number().int().min(5).max(100).default(25),
    type: optional(z.string().trim().toLowerCase().pipe(z.enum(["string", "hash", "list", "set", "zset"]))),
  }),

  analytics: z.object({ range: z.enum(["5m", "15m", "1h"]).default("1h") }),

  deleteKey: z.object({
    key: text(500).refine((value) => !value.includes("*"), "Choose one key, not a pattern"),
  }),

  invalidatePattern: z.object({ pattern: text(200) }),
};
