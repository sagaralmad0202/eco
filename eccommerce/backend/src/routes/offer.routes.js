const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const validate = require("../middleware/validate");
const controller = require("../controllers/offer.controller");
const { bestOfferQuerySchema } = require("../middleware/validators/offer.validators");

const router = createRateLimitedRouter("/api/offers");

// Public, like product prices: the product page shows the offer before sign-in.
router.get("/best", validate(bestOfferQuerySchema, "query"), controller.getBestOffer);

module.exports = router;
