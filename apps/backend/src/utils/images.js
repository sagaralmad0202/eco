// Every uploaded picture is decoded and written again as WebP.
//
// - What a file is, is decided by its content. The name and the type that come
//   with an upload are chosen by the sender.
// - Writing it again leaves nothing of the original file behind: no scripts, no
//   hidden data, and no camera details such as the place where it was taken.
// - WebP is a good deal smaller than JPEG or PNG at the same quality, and every
//   browser and phone the shop supports can show it.
const ApiError = require("./ApiError");
const logger = require("../lib/logger");

const READABLE = ["jpeg", "png", "webp", "gif"];
// A file of a few kilobytes can unpack to gigabytes.
const MAX_PIXELS = 50_000_000;
const QUALITY = 82;
// How hard the library looks for a smaller file, from 0 to 6. The usual 4 takes twice
// as long as 2 and saves 5 percent.
const EFFORT = 2;
// Usually far below one second, but the smallest servers get a tenth of a processor.
const MAX_SECONDS = 40;

let sharp;
/** Loaded on first use: a server without the image library can still sell. */
function imageLibrary() {
  if (!sharp) {
    try {
      sharp = require("sharp");
    } catch (err) {
      logger.error({ err }, "The image library (sharp) is not installed");
      throw ApiError.serviceUnavailable("Pictures cannot be uploaded right now. Please try again later.");
    }
    // One thread and no cache: small servers have little memory.
    sharp.concurrency(1);
    sharp.cache(false);
  }
  return sharp;
}

// One picture after the other, whoever sends it. Unpacked, each takes about 40 MB.
let line = Promise.resolve();
function whenFree(work) {
  const result = line.then(work);
  line = result.catch(() => {});
  return result;
}

/**
 * @param {Buffer} buffer the uploaded file
 * @param {{ maxSide: number }} options longest side of the result, in pixels
 * @returns {Promise<Buffer>} a WebP picture; an animation stays an animation
 */
async function toWebp(buffer, { maxSide }) {
  const open = imageLibrary();
  try {
    const input = { limitInputPixels: MAX_PIXELS, failOn: "error" };
    const { format } = await open(buffer, input).metadata();
    if (!READABLE.includes(format)) throw new Error(`${format} is not accepted`);

    return await whenFree(() =>
      open(buffer, { ...input, animated: format === "gif" || format === "webp" })
        .autoOrient()
        .resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
        .webp({ quality: QUALITY, effort: EFFORT })
        .timeout({ seconds: MAX_SECONDS })
        .toBuffer(),
    );
  } catch (err) {
    logger.info({ reason: err.message, bytes: buffer.length }, "Uploaded picture refused");
    if (err.message.startsWith("timeout")) {
      throw ApiError.serviceUnavailable("Preparing this picture took too long. Please choose a smaller one.");
    }
    throw ApiError.badRequest("This picture cannot be read. Please use a JPEG, PNG, WebP or GIF file.");
  }
}

module.exports = { toWebp };
