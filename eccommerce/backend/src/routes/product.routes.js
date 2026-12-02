const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const validate = require("../middleware/validate");
const { authenticate, requireRole } = require("../middleware/authenticate");
const controller = require("../controllers/product.controller");
const {
  listProductsSchema,
  slugParamSchema,
  createProductSchema,
} = require("../middleware/validators/product.validators");

const router = createRateLimitedRouter("/api/products");

// All public read-only endpoints — no authentication required.

router.get("/", validate(listProductsSchema, "query"), controller.listProducts);

router.post(
  "/",
  authenticate,
  requireRole("ADMIN"),
  validate(createProductSchema),
  controller.createProduct,
);

// Filter options and counts for the same query as GET /.
router.get("/facets", validate(listProductsSchema, "query"), controller.listFacets);

router.get("/categories", controller.listCategories);

router.get(
  "/categories/:slug",
  validate(slugParamSchema, "params"),
  controller.getCategory,
);

// Declared AFTER the fixed paths, otherwise "facets" or "categories" would be
// captured as a :slug and this route would shadow them.
router.get(
  "/:slug",
  validate(slugParamSchema, "params"),
  controller.getProductBySlug,
);

module.exports = router;
