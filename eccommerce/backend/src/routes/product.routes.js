const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const validate = require("../middleware/validate");
const { authenticate, requireRole } = require("../middleware/authenticate");
const controller = require("../controllers/product.controller");
const { listProductsSchema, slugParamSchema } = require("../middleware/validators/product.validators");

const router = createRateLimitedRouter("/api/products");

// All public read-only endpoints — no authentication required.

router.get("/", validate(listProductsSchema, "query"), controller.listProducts);

router.post("/", authenticate, requireRole("ADMIN"), controller.createProduct);

router.get("/categories", controller.listCategories);

// Declared AFTER /categories, otherwise "categories" would be captured
// as a :slug and this route would shadow it.
router.get(
  "/:slug",
  validate(slugParamSchema, "params"),
  controller.getProductBySlug,
);

module.exports = router;
