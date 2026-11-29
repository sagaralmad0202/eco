const asyncHandler = require("../utils/asyncHandler");
const {
  parseReviewQuery,
} = require("../middleware/validators/paymentOperations.validators");
const paymentOperations = require("../services/paymentOperations.service");

const listWebhookReviewEvents = asyncHandler(async (req, res) => {
  const query = parseReviewQuery(req.query);
  const result = await paymentOperations.listWebhookReviewEvents(query);
  res.json({ success: true, ...result });
});

module.exports = { listWebhookReviewEvents };
