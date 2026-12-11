const { z } = require("zod");

const updatePrivacySchema = z.object({
  marketing: z.boolean({ required_error: "Say whether marketing messages are allowed" }),
});

const deleteAccountSchema = z.object({
  confirm: z.literal("DELETE", {
    errorMap: () => ({ message: "Type DELETE to confirm" }),
  }),
  // Required by the service only for accounts without a social sign-in.
  password: z.string().min(1).max(128).optional(),
});

module.exports = { updatePrivacySchema, deleteAccountSchema };
