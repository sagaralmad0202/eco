const multer = require("multer");
const ApiError = require("../utils/ApiError");
const onePicture = require("./onePicture");

// A first look only: utils/images.js decides by the content. No SVG, because it
// can carry scripts.
const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_SIZE = 10 * 1024 * 1024; // 10 MB

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  if (ALLOWED_MIMES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      ApiError.badRequest(
        "Only image files (JPEG, PNG, WebP, GIF) are accepted",
      ),
      false,
    );
  }
}

const upload = multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE, files: 1 } });

// Accepts a single file from fields named 'file', 'image', or 'avatar'
module.exports = onePicture(
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "image", maxCount: 1 },
    { name: "avatar", maxCount: 1 },
  ]),
  MAX_SIZE,
);
