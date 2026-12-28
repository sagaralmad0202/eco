// Receives one picture into memory, for fileUpload.js and avatarUpload.js.
//
// A picture stays in memory until it is stored, and unpacked it takes several
// times the size of its file. So only a few are taken at the same time: a small
// server that runs out of memory restarts, and the whole shop is gone meanwhile.
const multer = require("multer");
const ApiError = require("../utils/ApiError");

const AT_ONCE = 5;
const RETRY_AFTER_SECONDS = 5;
let open = 0;

function takeSlot(_req, res, next) {
  if (open >= AT_ONCE) {
    const err = ApiError.serviceUnavailable("Many pictures are being uploaded right now. Please try again in a moment.");
    err.retryAfter = RETRY_AFTER_SECONDS;
    return next(err);
  }
  open += 1;
  // Also when the visitor leaves, or the time is up.
  res.once("close", () => {
    open -= 1;
  });
  return next();
}

function explain(err, maxSize) {
  if (!(err instanceof multer.MulterError)) return err;
  if (err.code === "LIMIT_FILE_SIZE") {
    return new ApiError(413, `This picture is larger than ${maxSize / 1024 / 1024} MB. Please choose a smaller one.`);
  }
  return ApiError.badRequest("Please send one picture at a time.");
}

/** @param {Function} receive a multer middleware */
module.exports = (receive, maxSize) => [
  takeSlot,
  (req, res, next) => receive(req, res, (err) => next(explain(err, maxSize))),
];
