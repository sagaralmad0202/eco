const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const userService = require("../services/user.service");
const uploadService = require("../services/upload.service");

const getProfile = asyncHandler(async (req, res) => {
  const user = await userService.getProfile(req.user.id);
  res.json({ success: true, data: { user } });
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateProfile(req.user.id, req.body);
  res.json({
    success: true,
    message: "Profile updated successfully",
    data: { user },
  });
});

const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest("No image file was uploaded");

  const avatarUrl = await uploadService.storeAvatar(req.file, req.user.id);
  const user = await userService.updateAvatar(req.user.id, avatarUrl);
  res.json({
    success: true,
    message: "Profile updated successfully",
    data: { user },
  });
});

module.exports = { getProfile, updateProfile, uploadAvatar };
