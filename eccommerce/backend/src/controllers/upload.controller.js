const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const uploadService = require("../services/upload.service");

const uploadFile = asyncHandler(async (req, res) => {
  const file =
    req.files?.file?.[0] ||
    req.files?.image?.[0] ||
    req.files?.avatar?.[0] ||
    req.file;
  if (!file) {
    throw ApiError.badRequest(
      "No file was uploaded. Provide a file in 'file', 'image', or 'avatar' field.",
    );
  }

  const isAvatar = req.query?.type === "avatar" || req.body?.type === "avatar";
  const data = await uploadService.uploadFile(file, req.user?.id, isAvatar);
  res.status(201).json({
    success: true,
    message: isAvatar
      ? "Profile updated successfully"
      : "File uploaded successfully",
    data,
  });
});

module.exports = { uploadFile };
