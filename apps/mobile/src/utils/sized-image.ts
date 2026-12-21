import { Image } from 'expo-image';
import { Dimensions, PixelRatio } from 'react-native';

/**
 * Same fixed widths as the website (apps/web/src/utils/productImageSources.js), so the
 * phone and the browser reuse the same resized copies Cloudinary has already built and
 * cached instead of each creating (and billing) their own.
 */
const CLOUDINARY_WIDTHS = [400, 800, 1200, 1600] as const;
const UPLOAD_SEGMENT = '/image/upload/';

/**
 * Cloudinary URL resized for a slot `displayWidth` points wide on this screen: the
 * smallest shared width that still covers it in real pixels, in the best format the
 * device accepts (f_auto) at an automatic quality (q_auto), never upscaled (c_limit).
 *
 * Anything that is not a plain Cloudinary delivery URL (local /media files, already
 * transformed URLs, bad input) comes back unchanged, so this is always safe to call.
 */
export function sizedImage(url: string | null | undefined, displayWidth: number): string | undefined {
  if (!url) return undefined;
  if (!url.includes('res.cloudinary.com/')) return url;

  const index = url.indexOf(UPLOAD_SEGMENT);
  if (index < 0) return url;

  const head = url.slice(0, index + UPLOAD_SEGMENT.length);
  const rest = url.slice(head.length);
  // The first segment after /upload/ is a version (v123) or the start of the public id.
  // A comma or an "x_" prefix means the URL already carries a transformation: keep it.
  const first = rest.split('/', 1)[0];
  if (first.includes(',') || /^[a-z]{1,3}_[^/]+$/.test(first)) return url;

  const needed = Math.ceil(displayWidth * PixelRatio.get());
  const width = CLOUDINARY_WIDTHS.find((w) => w >= needed) ?? CLOUDINARY_WIDTHS[CLOUDINARY_WIDTHS.length - 1];
  return `${head}f_auto,q_auto,c_limit,w_${width}/${rest}`;
}

/** Width of the product page's main photo: the full screen, capped like the page (720). */
export function galleryImageWidth() {
  return Math.min(Dimensions.get('window').width, 720);
}

/**
 * Starts downloading a product's main photo at the size the product page will ask for,
 * the moment its card is tapped, so the photo is usually ready when the page opens.
 * Fire-and-forget: a failed prefetch only means the page loads it the normal way.
 */
export function prefetchProductImage(url: string | null | undefined) {
  const sized = sizedImage(url, galleryImageWidth());
  if (sized) void Image.prefetch(sized, 'memory-disk').catch(() => undefined);
}

/** Prefetches several images (e.g. every photo in a product gallery) at one slot width. */
export function prefetchImages(urls: (string | null | undefined)[], displayWidth: number) {
  const sized = urls.map((url) => sizedImage(url, displayWidth)).filter((url): url is string => Boolean(url));
  if (sized.length) void Image.prefetch(sized, 'memory-disk').catch(() => undefined);
}

/**
 * The same sized Cloudinary copy in black and white (e_grayscale), done by Cloudinary so it
 * looks the same on iOS and Android. A non-Cloudinary URL comes back sized as usual, in colour.
 */
export function grayscaleImage(url: string | null | undefined, displayWidth: number): string | undefined {
  const sized = sizedImage(url, displayWidth);
  if (!sized || sized === url) return sized;
  return sized.replace(/\/image\/upload\/(f_auto,q_auto,c_limit,w_\d+)\//, '/image/upload/$1,e_grayscale/');
}
