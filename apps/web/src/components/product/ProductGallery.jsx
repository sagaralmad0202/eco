import { useCallback, useState } from "react";
import useWishlistToggle from "../../hooks/useWishlistToggle";
import { model3dFor } from "../../data/product3dModels";
import Spin360 from "./Spin360";
import Viewer3D from "./Viewer3D";
import { productImageSources } from "../../utils/productImageSources";
import CrossfadeImage from "./CrossfadeImage";

// Close-ups of the fabric: WebP copies of the photos of the same name in
// apps/backend/public/products/women-tops-shirts. They get fresh URLs from the
// build, because the media server's old URLs are cached as immutable.
const fabricPhotos = import.meta.glob("../../assets/fabric/*.webp", { eager: true, import: "default", query: "?url" });
const withoutExtension = (filename) => filename?.replace(/\.\w+$/, "");
const fabricPhotosByName = new Map(
  Object.entries(fabricPhotos).map(([path, url]) => [withoutExtension(path.split("/").pop()), url]),
);

function fabricPhotoUrl(url) {
  // Images may be served from the local media route (/media/...) or object storage (/images/...).
  const filename = url?.match(/\/(?:media|images)\/products\/women-tops-shirts\/([^/?#]+)(?=[?#]|$)/)?.[1];
  return fabricPhotosByName.get(withoutExtension(filename));
}

const fileOf = (url) => String(url ?? "").split(/[?#]/, 1)[0].split("/").pop();

/**
 * Rotation frames for the 360° viewer: front → side → back → other side.
 * Only the side photo exists, so it is mirrored to stand in for the other side.
 * Returns null when the product lacks a side or back view.
 */
function spinFramesFrom(images) {
  const [front, ...rest] = images;
  const side = rest.find((u) => /-side(?:-model)?(?:-[a-z0-9-]+)?\.(?:jpe?g|png|webp)$/i.test(fileOf(u)));
  const back = rest.find((u) => /-back(?:-model)?(?:-[a-z0-9-]+)?\.(?:jpe?g|png|webp)$/i.test(fileOf(u)));
  if (!front || !side || !back) return null;
  const frame = (url, label, mirrored = false) => {
    const s = productImageSources(url);
    return { src: s?.retina || url, srcSet: s?.cardSrcSet, label, mirrored };
  };
  return [
    frame(front, "Front"),
    frame(side, "Side"),
    frame(back, "Back"),
    frame(side, "Other side", true),
  ];
}

export default function ProductGallery({
  images = [],
  product,
  selectedColor,
}) {
  const { isLiked, isPending, toggle } = useWishlistToggle(product);

  const galleryImages = Array.isArray(images) ? images.filter(Boolean) : [];
  const heroImage = galleryImages[0];
  const heroSources = productImageSources(heroImage);
  const spinFrames = spinFramesFrom(galleryImages);
  const model3d = model3dFor(product, selectedColor);
  // Remember which hero the viewer was opened on: switching colour closes it.
  const [spinFor, setSpinFor] = useState(null);
  // A 3D file that fails to load falls back to the photo spin.
  const [failed3d, setFailed3d] = useState(null);
  const use3d = Boolean(model3d) && failed3d !== model3d;
  const canRotate = Boolean(heroImage) && (use3d || spinFrames !== null);
  const spinning = Boolean(heroImage) && canRotate && spinFor === heroImage;
  const on3dError = useCallback(() => setFailed3d(model3d), [model3d]);

  return (
    <div className="relative">
      <div>
        {/* Main/Hero Image */}
        <div className="relative">
          {spinning ? (
            <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#F4F4F4] dark:bg-neutral-800">
              {use3d ? (
                <Viewer3D
                  key={model3d}
                  src={model3d}
                  poster={heroSources?.retina || heroImage}
                  alt={product?.name || "Product"}
                  onClose={() => setSpinFor(null)}
                  onError={on3dError}
                />
              ) : spinFrames ? (
                <Spin360
                  frames={spinFrames}
                  alt={product?.name || "Product"}
                  onClose={() => setSpinFor(null)}
                />
              ) : null}
            </div>
          ) : heroImage ? (
          <>
          {canRotate ? (
            <button
              type="button"
              onClick={() => setSpinFor(heroImage)}
              aria-label={use3d ? "View in 3D" : "View in 360°"}
              className="absolute top-3 right-3 z-10 flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-neutral-900 nc-shadow-lg transition-transform hover:scale-105 active:scale-95 dark:bg-neutral-900 dark:text-white"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12c0 2.2-4 4-9 4s-9-1.8-9-4 4-4 9-4c2.1 0 4 .3 5.6.9" />
                <path d="m15 6.5 2.6 2.4-2.4 2.6" />
              </svg>
              {use3d ? "3D" : "360°"}
            </button>
          ) : null}
          <a
            href={heroImage}
            target="_blank"
            rel="noopener noreferrer"
            title="Open full-size image in a new tab"
            className="block relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#F4F4F4] dark:bg-neutral-800 cursor-pointer"
          >
            <CrossfadeImage
              alt={product?.name || "Product"}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover object-top"
              src={heroSources?.retina || heroImage}
              srcSet={heroSources?.cardSrcSet}
              sizes="(min-width: 1024px) 55vw, 100vw"
            />
          </a>
          </>
          ) : (
            <div
              role="img"
              aria-label={`${product?.name || "Product"} photo coming soon`}
              className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-2xl bg-[#F4F4F4] dark:bg-neutral-800"
            >
              <div className="flex flex-col items-center gap-3 px-6 text-center text-neutral-500 dark:text-neutral-400">
                <svg
                  viewBox="0 0 48 48"
                  fill="none"
                  className="h-12 w-12"
                  aria-hidden="true"
                >
                  <rect x="5" y="7" width="38" height="34" rx="4" stroke="currentColor" strokeWidth="2" />
                  <circle cx="17" cy="18" r="3" stroke="currentColor" strokeWidth="2" />
                  <path d="m7 35 11-11 7 7 5-5 11 11" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                </svg>
                <p className="text-sm font-medium">Product photos coming soon</p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-6">
          {galleryImages.slice(1, 4).map((img, idx) => {
            const fabricPhoto = idx === 2 ? fabricPhotoUrl(img) : undefined;
            const imageUrl = fabricPhoto || img;
            const imageSources = fabricPhoto ? null : productImageSources(imageUrl);

            return (
              <a
                key={idx}
                href={imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={fabricPhoto ? "Open full-size fabric photo" : "Open full-size photo in a new tab"}
                className="block relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#F4F4F4] dark:bg-neutral-800 cursor-pointer"
              >
                <CrossfadeImage
                  settle={!fabricPhoto}
                  src={imageSources?.retina || imageUrl}
                  srcSet={imageSources?.cardSrcSet}
                  sizes="(min-width: 1024px) 27.5vw, 50vw"
                  alt={
                    fabricPhoto
                      ? `${product?.name || "Product"} — neckline and fabric detail on model`
                      : `${product?.name || "Product"} — photo ${idx + 2}`
                  }
                  loading="lazy"
                  decoding="async"
                  className={
                    fabricPhoto
                      ? "absolute top-0 left-1/2 h-auto w-[215%] max-w-none -translate-x-1/2 -translate-y-[11%]"
                      : "absolute inset-0 h-full w-full object-cover object-top"
                  }
                />
              </a>
            );
          })}
        </div>
      </div>

      {/* Wishlist Heart Button */}
      <button
        onClick={() => void toggle()}
        disabled={isPending}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-neutral-700 nc-shadow-lg dark:bg-neutral-900 dark:text-neutral-200 absolute top-3 left-3 z-10 cursor-pointer hover:scale-110 active:scale-95 transition-transform"
        aria-label={isLiked ? "Remove from wishlist" : "Add to wishlist"}
        aria-pressed={isLiked}
      >
        <svg className={`h-5 w-5 ${isLiked ? "text-red-500" : ""}`} viewBox="0 0 24 24" fill="none">
          <path
            d="M12.62 20.81C12.28 20.93 11.72 20.93 11.38 20.81C8.48 19.82 2 15.69 2 8.68998C2 5.59998 4.49 3.09998 7.56 3.09998C9.38 3.09998 10.99 3.97998 12 5.33998C13.01 3.97998 14.63 3.09998 16.44 3.09998C19.51 3.09998 22 5.59998 22 8.68998C22 15.69 15.52 19.82 12.62 20.81Z"
            stroke="currentColor"
            fill={isLiked ? "currentColor" : "none"}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
