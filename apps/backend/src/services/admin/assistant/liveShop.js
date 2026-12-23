const { getTodo } = require("../dashboard.service");
const { getReport } = require("../sales.service");
const { listOrders, getOrder } = require("../orders.service");
const { listProducts, getProduct } = require("../products.service");
const { listStock } = require("../stock.service");
const { listCoupons } = require("../coupons.service");
const { listPayments } = require("../payments.service");
const { getSummary } = require("../customers.service");

/** What the assistant can look up in the real shop. sampleShop.js has the same functions. */
module.exports = {
  getTodo,
  getReport,
  listOrders,
  getOrder,
  listProducts,
  getProduct,
  listStock,
  listCoupons,
  listPayments,
  getSummary,
};
