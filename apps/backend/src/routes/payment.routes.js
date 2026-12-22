const { createRateLimitedRouter } = require("../lib/rateLimiter/router");

const {
  authenticate,
  requireVerifiedEmail,
} = require("../middleware/authenticate");
const { idempotency } = require("../middleware/idempotency");
const validate = require("../middleware/validate");
const controller = require("../controllers/payment.controller");
const savedCards = require("../controllers/savedCard.controller");
const {
  confirmCardVerificationSchema,
  createRazorpayOrderSchema,
  verifyRazorpayPaymentSchema,
} = require("../middleware/validators/payment.validators");

// Payments are the financial critical path. Both authentication and email
// verification are required — an unverified account must not be able to
// initiate a payment. The shared limiter runs before either check.
//
// Idempotency is enforced on both endpoints: creating a Razorpay order and
// verifying a payment are both one-shot operations where duplicate execution
// can cause financial inconsistency.
const router = createRateLimitedRouter("/api/payments", {
  middleware: [authenticate, requireVerifiedEmail],
});
router.post(
  "/razorpay/create-order",
  idempotency(),
  validate(createRazorpayOrderSchema),
  controller.createRazorpayOrder,
);
router.post(
  "/razorpay/verify",
  idempotency(),
  validate(verifyRazorpayPaymentSchema),
  controller.verifyRazorpayPayment,
);

// Saved cards (Razorpay tokenisation). Card details stay at Razorpay; these only
// return name, network, type, last 4 digits and expiry, keyed by an opaque id.
// Adding a card is a refunded Rs 1 payment. Confirming it is safe to repeat.
router.post("/saved-cards/customer", savedCards.getCustomer);
router.get("/saved-cards", savedCards.listSavedCards);
router.post("/saved-cards/verification", savedCards.startVerification);
router.post(
  "/saved-cards/verification/confirm",
  validate(confirmCardVerificationSchema),
  savedCards.confirmVerification,
);
router.delete("/saved-cards/:cardId", savedCards.deleteSavedCard);

module.exports = router;

