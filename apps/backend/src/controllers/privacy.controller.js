const asyncHandler = require("../utils/asyncHandler");
const { clearAuthCookies } = require("./auth.controller");
const privacyService = require("../services/privacy.service");

// Every handler works on req.user (set by authenticate), never on an id from
// the URL, so one customer can never read or erase another's data.

const getPrivacy = asyncHandler(async (req, res) => {
  const settings = await privacyService.getPrivacySettings(req.user.id);
  res.json({ success: true, data: settings });
});

const updatePrivacy = asyncHandler(async (req, res) => {
  const settings = await privacyService.setMarketingConsent(req.user.id, req.body.marketing);
  res.json({ success: true, message: "Privacy settings saved", data: settings });
});

const exportData = asyncHandler(async (req, res) => {
  const data = await privacyService.exportUserData(req.user.id);
  const day = data.exportedAt.slice(0, 10);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Disposition", `attachment; filename="eco-my-data-${day}.json"`);
  res.json({ success: true, data });
});

const deleteAccount = asyncHandler(async (req, res) => {
  const result = await privacyService.deleteAccount(req.user.id, {
    password: req.body.password,
  });
  // Web sessions live in cookies; drop them so the browser is signed out now.
  clearAuthCookies(res);
  res.json({ success: true, message: "Your account has been deleted", data: result });
});

module.exports = { getPrivacy, updatePrivacy, exportData, deleteAccount };
