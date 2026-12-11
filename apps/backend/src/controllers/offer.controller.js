const asyncHandler = require("../utils/asyncHandler");
const offerService = require("../services/offer.service");

// The automatic offer an order of this amount would get, or null.
const getBestOffer = asyncHandler(async (req, res) => {
  const { amount } = req.validatedQuery || req.query;
  const best = await offerService.bestAutoOffer(amount);
  res.json({ success: true, data: offerService.serialiseOffer(best) });
});

module.exports = { getBestOffer };
