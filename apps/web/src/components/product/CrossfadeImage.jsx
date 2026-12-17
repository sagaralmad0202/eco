import { useEffect, useRef, useState } from "react";

/**
 * <img> that cross-fades when its source changes (e.g. picking another colour).
 *
 * The new photo is downloaded and decoded off-screen first; only then does it
 * replace the old one, and the old photo is laid on top and faded out. So the
 * shopper never sees a blank box or a half-painted image, just one photo
 * melting into the next. Honours prefers-reduced-motion (instant swap).
 *
 * Takes the same props as <img>; `className` should position it (e.g.
 * "absolute inset-0 h-full w-full object-cover").
 */
/** `settle={false}` skips the slight zoom, for images that already use transforms. */
export default function CrossfadeImage({ src, srcSet, sizes, alt = "", className = "", settle = true, ...imgProps }) {
  const [shown, setShown] = useState({ src, srcSet });
  const [leaving, setLeaving] = useState(null);
  const shownRef = useRef(shown);

  useEffect(() => {
    if (src === shownRef.current.src && srcSet === shownRef.current.srcSet) return undefined;
    let cancelled = false;

    const next = { src, srcSet };
    const preload = new Image();
    if (sizes) preload.sizes = sizes;
    if (srcSet) preload.srcset = srcSet;
    preload.src = src;

    const swap = () => {
      if (cancelled) return;
      setLeaving({ ...shownRef.current, key: `${shownRef.current.src}|${Date.now()}` });
      shownRef.current = next;
      setShown(next);
    };
    // decode() resolves once the pixels are ready to paint; if it fails (or is
    // unsupported) swap anyway and let the <img> show its normal loading/error state.
    (preload.decode ? preload.decode() : Promise.reject()).then(swap, swap);

    return () => {
      cancelled = true;
    };
  }, [src, srcSet, sizes]);

  return (
    <>
      <img
        {...imgProps}
        src={shown.src}
        srcSet={shown.srcSet}
        sizes={sizes}
        alt={alt}
        className={`${className} ${leaving && settle ? "pdp-photo-settle" : ""}`}
      />
      {leaving && (
        <img
          key={leaving.key}
          src={leaving.src}
          srcSet={leaving.srcSet}
          sizes={sizes}
          alt=""
          aria-hidden="true"
          decoding="sync"
          className={`${className} pdp-photo-leave pointer-events-none`}
          onAnimationEnd={() => setLeaving(null)}
        />
      )}
    </>
  );
}
