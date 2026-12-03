const { z } = require("zod");

// Kept as a string so the amount reaches Decimal arithmetic untouched.
const bestOfferQuerySchema = z.object({
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, "amount must be rupees, e.g. 799 or 799.00"),
});

module.exports = { bestOfferQuerySchema };
