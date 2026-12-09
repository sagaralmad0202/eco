// Fixed widths only: every distinct width is a derived asset Cloudinary has to
// create (and bill) once, so a short, shared list keeps transformation credits
// predictable while still covering phone cards up to retina desktop heroes.
const CLOUDINARY_WIDTHS = [400, 800, 1200, 1600];
const CLOUDINARY_UPLOAD_SEGMENT = "/image/upload/";

/**
 * Cloudinary delivery URL resized to `width` (never upscaled), in the best
 * format the browser accepts at an automatic quality. Returns null when the
 * URL already carries a transformation that should not be second-guessed.
 */
function cloudinaryVariant(parsed, width) {
  const index = parsed.pathname.indexOf(CLOUDINARY_UPLOAD_SEGMENT);
  if (index < 0) return null;
  const head = parsed.pathname.slice(0, index + CLOUDINARY_UPLOAD_SEGMENT.length);
  const rest = parsed.pathname.slice(head.length);
  // The first segment after /upload/ is a version (v123) or the start of the
  // public id. A comma or an "x_" prefix means it is already a transformation.
  const first = rest.split("/", 1)[0];
  if (first.includes(",") || /^[a-z]{1,3}_[^/]+$/.test(first)) return null;
  return `${parsed.origin}${head}f_auto,q_auto,c_limit,w_${width}/${rest}`;
}

function cloudinarySources(parsed) {
  if (!/(^|\.)res\.cloudinary\.com$/i.test(parsed.hostname)) return null;
  const variants = CLOUDINARY_WIDTHS.map((width) => [width, cloudinaryVariant(parsed, width)]);
  if (variants.some(([, variantUrl]) => !variantUrl)) return null;
  const byWidth = Object.fromEntries(variants);
  return {
    full: byWidth[1600],
    card: byWidth[400],
    retina: byWidth[800],
    cardSrcSet: variants.map(([width, variantUrl]) => `${variantUrl} ${width}w`).join(", "),
  };
}

/**
 * Returns responsive variants for a product image URL, or null when no smaller
 * copy is known (callers then fall back to the URL itself).
 *
 * - Cloudinary: resized, auto-format copies at a few fixed widths.
 * - Versioned originals (`?v=<hash>&w=<width>`): pre-built 400w/800w WebP
 *   copies next to the original. The source URL still points at the
 *   byte-for-byte original; only card copies are WebP.
 */
export function productImageSources(url) {
  if (typeof url !== "string") return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  const cloudinary = cloudinarySources(parsed);
  if (cloudinary) return cloudinary;

  const hash = parsed.searchParams.get("v");
  const sourceWidth = Number(parsed.searchParams.get("w"));
  if (!/^[a-f0-9]{16}$/i.test(hash || "") || !Number.isFinite(sourceWidth) || sourceWidth <= 0) {
    return null;
  }
  const extensionIndex = parsed.pathname.lastIndexOf(".");
  if (extensionIndex < 0) return null;

  const baseUrl = `${parsed.origin}${parsed.pathname.slice(0, extensionIndex)}`;
  const full = parsed.toString();
  const card = sourceWidth <= 400 ? full : `${baseUrl}.${hash}.400w.webp`;
  const retina = sourceWidth <= 800 ? full : `${baseUrl}.${hash}.800w.webp`;
  const cardWidth = sourceWidth > 400 ? 400 : sourceWidth;
  const retinaWidth = sourceWidth > 800 ? 800 : sourceWidth;

  return {
    full,
    card,
    retina,
    cardSrcSet: cardWidth === retinaWidth
      ? `${card} ${cardWidth}w`
      : `${card} ${cardWidth}w, ${retina} ${retinaWidth}w`,
  };
}
