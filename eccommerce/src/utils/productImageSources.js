/**
 * Returns responsive variants for a versioned original image URL. The source
 * URL still points at the byte-for-byte original; only card copies are WebP.
 */
export function productImageSources(url) {
  if (typeof url !== "string") return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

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
