const asyncHandler = require("../utils/asyncHandler");
const sales = require("../services/admin/sales.service");
const orders = require("../services/admin/orders.service");
const products = require("../services/admin/products.service");
const customers = require("../services/admin/customers.service");
const coupons = require("../services/admin/coupons.service");
const reviews = require("../services/admin/reviews.service");
const payments = require("../services/admin/payments.service");
const stock = require("../services/admin/stock.service");
const categories = require("../services/admin/categories.service");
const assistant = require("../services/admin/assistant.service");
const messages = require("../services/admin/messages.service");
const { getDashboard, getTodo } = require("../services/admin/dashboard.service");
const { getPerformance } = require("../services/admin/performance.service");

// Admin answers hold customer details and live stock: never cache them.
const respond = (work, status = 200) =>
  asyncHandler(async (req, res) => {
    const data = await work(req);
    res.set("Cache-Control", "no-store");
    res.status(status).json({ success: true, data: data ?? null });
  });

module.exports = {
  dashboard: respond((req) => getDashboard(req.query)),
  report: respond((req) => sales.getReport(req.query)),
  performance: respond((req) => getPerformance(req.query)),

  listOrders: respond((req) => orders.listOrders(req.query)),
  getOrder: respond((req) => orders.getOrder(req.params.id)),
  changeOrderStatus: respond((req) => orders.changeStatus(req.user.id, req.params.id, req.body)),
  setOrderDelivery: respond((req) => orders.setDelivery(req.user.id, req.params.id, req.body)),
  resetOrderDelivery: respond((req) => orders.setDelivery(req.user.id, req.params.id, null)),

  listProducts: respond((req) => products.listProducts(req.query)),
  getProduct: respond((req) => products.getProduct(req.params.id)),
  updateProduct: respond((req) => products.updateProduct(req.user.id, req.params.id, req.body)),
  setProductActive: respond((req) => products.setActive(req.user.id, req.params.id, req.body.isActive)),
  deleteProduct: respond((req) => products.deleteProduct(req.user.id, req.params.id)),

  todo: respond(() => getTodo()),

  listPayments: respond((req) => payments.listPayments(req.query)),
  getPayment: respond((req) => payments.getPayment(req.params.id)),

  listStock: respond((req) => stock.listStock(req.query)),
  setStock: respond((req) => stock.setStock(req.user.id, req.params.id, req.body)),

  listCategories: respond(() => categories.listCategories()),
  createCategory: respond((req) => categories.createCategory(req.user.id, req.body), 201),
  updateCategory: respond((req) => categories.updateCategory(req.user.id, req.params.id, req.body)),
  deleteCategory: respond((req) => categories.deleteCategory(req.user.id, req.params.id)),

  listMessages: respond((req) => messages.listMessages(req.query)),
  setMessageStatus: respond((req) => messages.setMessageStatus(req.user.id, req.params.id, req.body.status)),
  deleteMessage: respond((req) => messages.deleteMessage(req.user.id, req.params.id)),

  listCustomers: respond((req) => customers.listCustomers(req.query)),
  customerSummary: respond(() => customers.getSummary()),
  getCustomer: respond((req) => customers.getCustomer(req.params.id)),
  updateCustomer: respond((req) => customers.updateCustomer(req.user.id, req.params.id, req.body)),
  deleteCustomer: respond((req) => customers.deleteCustomer(req.user.id, req.params.id)),

  listCoupons: respond((req) => coupons.listCoupons(req.query)),
  createCoupon: respond((req) => coupons.createCoupon(req.user.id, req.body), 201),
  updateCoupon: respond((req) => coupons.updateCoupon(req.user.id, req.params.id, req.body)),
  deleteCoupon: respond((req) => coupons.deleteCoupon(req.user.id, req.params.id)),

  listReviews: respond((req) => reviews.listReviews(req.query)),
  assistantStatus: respond(() => assistant.status()),
  askAssistant: respond((req) => assistant.ask(req.user.id, req.body, req.signal)),

  deleteReview: respond((req) => reviews.deleteReview(req.user.id, req.params.id)),
};
