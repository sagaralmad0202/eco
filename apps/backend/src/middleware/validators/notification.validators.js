const { z } = require("zod");
const { TYPES, CATEGORIES, APPS } = require("../../services/notifications/catalogue");

// Which app is asking. Decides what is shown, never whose it is.
const appQuerySchema = z.object({ app: z.enum(APPS).optional() });

const listQuerySchema = appQuerySchema.extend({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(["all", "unread", "read"]).default("all"),
  type: z.enum(Object.keys(TYPES)).optional(),
  category: z.enum(Object.keys(CATEGORIES)).optional(),
  sort: z.enum(["newest", "oldest"]).default("newest"),
});

const idParamSchema = z.object({ id: z.string().uuid("This is not a notification id") });

const channels = { inApp: z.boolean().optional(), email: z.boolean().optional() };
const says = (v) => v.inApp !== undefined || v.email !== undefined;

const updatePreferencesSchema = z
  .object({
    ...channels, // the main switches
    categories: z
      .array(z.object({ id: z.enum(Object.keys(CATEGORIES)), ...channels }).refine(says, "Say what to switch"))
      .max(Object.keys(CATEGORIES).length)
      .refine((list) => new Set(list.map((c) => c.id)).size === list.length, "Name each category once")
      .optional(),
  })
  .refine((v) => says(v) || v.categories?.length, "Say what to switch");

module.exports = { appQuerySchema, listQuerySchema, idParamSchema, updatePreferencesSchema };
