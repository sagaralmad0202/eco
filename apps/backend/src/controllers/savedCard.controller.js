const asyncHandler = require("../utils/asyncHandler");
const savedCardService = require("../services/savedCard.service");

const getCustomer = asyncHandler(async (req, res) => {
  const customerId = await savedCardService.ensureCustomer(req.user.id);
  res.json({ success: true, data: { customerId } });
});

const listSavedCards = asyncHandler(async (req, res) => {
  const cards = await savedCardService.listSavedCards(req.user.id);
  res.json({ success: true, data: cards });
});

const deleteSavedCard = asyncHandler(async (req, res) => {
  await savedCardService.deleteSavedCard(req.user.id, req.params.cardId);
  res.json({ success: true, message: "Saved card removed" });
});

const startVerification = asyncHandler(async (req, res) => {
  const data = await savedCardService.startCardVerification(req.user.id);
  res.status(201).json({ success: true, data });
});

const confirmVerification = asyncHandler(async (req, res) => {
  const data = await savedCardService.confirmCardVerification(req.user.id, req.body);
  res.json({ success: true, data });
});

module.exports = {
  getCustomer,
  listSavedCards,
  deleteSavedCard,
  startVerification,
  confirmVerification,
};
