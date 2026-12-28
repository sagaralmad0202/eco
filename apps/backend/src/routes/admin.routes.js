const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const { authenticate, requireRole } = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const schemas = require("../middleware/validators/admin.validators");
const controller = require("../controllers/admin.controller");

// Everything behind the admin website (apps/admin). Admins only.
const router = createRateLimitedRouter("/api/admin", {
  middleware: [authenticate, requireRole("ADMIN")],
});

const id = validate(schemas.idParam, "params");
const query = (schema) => validate(schema, "query");

router.get("/todo", controller.todo);
router.get("/dashboard", query(schemas.dashboard), controller.dashboard);
router.get("/reports/sales", query(schemas.report), controller.report);
router.get("/performance", query(schemas.performance), controller.performance);

router.get("/orders", query(schemas.listOrders), controller.listOrders);
router.get("/orders/:id", id, controller.getOrder);
router.patch("/orders/:id/status", id, validate(schemas.changeStatus), controller.changeOrderStatus);
router.put("/orders/:id/delivery", id, validate(schemas.setDelivery), controller.setOrderDelivery);
router.delete("/orders/:id/delivery", id, controller.resetOrderDelivery);

// New products are added through the existing POST /api/products.
router.get("/products", query(schemas.listProducts), controller.listProducts);
router.get("/products/:id", id, controller.getProduct);
router.put("/products/:id", id, validate(schemas.updateProduct), controller.updateProduct);
router.patch("/products/:id/active", id, validate(schemas.setActive), controller.setProductActive);
router.delete("/products/:id", id, controller.deleteProduct);

// Money is only shown here. Refunds are made in Razorpay.
router.get("/payments", query(schemas.listPayments), controller.listPayments);
router.get("/payments/:id", id, controller.getPayment);

router.get("/stock", query(schemas.listStock), controller.listStock);
router.patch("/stock/:id", id, validate(schemas.setStock), controller.setStock);

router.get("/categories", controller.listCategories);
router.post("/categories", validate(schemas.createCategory), controller.createCategory);
router.patch("/categories/:id", id, validate(schemas.updateCategory), controller.updateCategory);
router.delete("/categories/:id", id, controller.deleteCategory);

router.get("/messages", query(schemas.listMessages), controller.listMessages);
router.patch("/messages/:id", id, validate(schemas.setMessageStatus), controller.setMessageStatus);
router.delete("/messages/:id", id, controller.deleteMessage);

router.get("/customers", query(schemas.listCustomers), controller.listCustomers);
// Before /:id, which would take "summary" for an id.
router.get("/customers/summary", controller.customerSummary);
router.get("/customers/:id", id, controller.getCustomer);
router.patch("/customers/:id", id, validate(schemas.updateCustomer), controller.updateCustomer);
router.delete("/customers/:id", id, controller.deleteCustomer);

router.get("/coupons", query(schemas.listCoupons), controller.listCoupons);
router.post("/coupons", validate(schemas.createCoupon), controller.createCoupon);
router.put("/coupons/:id", id, validate(schemas.updateCoupon), controller.updateCoupon);
router.delete("/coupons/:id", id, controller.deleteCoupon);

router.get("/reviews", query(schemas.listReviews), controller.listReviews);
router.delete("/reviews/:id", id, controller.deleteReview);

// Mira, the assistant. It looks things up and prepares changes, but saves nothing.
router.get("/assistant", controller.assistantStatus);
router.post("/assistant", validate(schemas.askAssistant), controller.askAssistant);

module.exports = router;
