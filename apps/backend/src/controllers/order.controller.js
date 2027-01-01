const asyncHandler = require("../utils/asyncHandler");
const orderService = require("../services/order.service");
const cartService = require("../services/cart.service");
const paymentService = require("../services/payment.service");

const create = asyncHandler(async (req, res) => {
  const order = await orderService.createOrder(req.user.id, req.body);
  res.status(201).json({
    success: true,
    message: "Order created successfully",
    data: order,
  });
});

const quote = asyncHandler(async (req, res) => {
  const data = await cartService.quoteWithCode({ userId: req.user.id }, req.body.couponCode);
  res.json({ success: true, data });
});

const list = asyncHandler(async (req, res) => {
  const result = await orderService.listOrders(req.user.id, req.query);
  res.json({ success: true, ...result });
});

const history = asyncHandler(async (req, res) => {
  const result = await orderService.listOrders(req.user.id, req.query);
  res.json({
    success: true,
    message: "Order history retrieved successfully",
    ...result,
  });
});

const get = asyncHandler(async (req, res) => {
  const order = await orderService.getOrder(req.user.id, req.params.id);
  res.json({ success: true, data: order });
});

const cancel = asyncHandler(async (req, res) => {
  const { unpaidOnly } = req.body;
  if (unpaidOnly) await paymentService.confirmIfPaid(req.user.id, req.params.id);
  const order = await orderService.cancelOrder(req.user.id, req.params.id, { unpaidOnly });
  res.json({
    success: true,
    message: "Order cancelled successfully",
    data: order,
  });
});

const rate = asyncHandler(async (req, res) => {
  const rating = await orderService.rateOrder(
    req.user.id,
    req.params.id,
    req.body.rating,
  );
  res.json({ success: true, message: "Rating saved", data: rating });
});

module.exports = { create, quote, list, history, get, cancel, rate };
