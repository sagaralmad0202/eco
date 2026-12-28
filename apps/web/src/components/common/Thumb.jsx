import { productImageSources } from "../../utils/productImageSources";

/**
 * A small product picture that fills the box around it. It asks for the
 * smallest stored copy, and only when it comes near the screen. The box needs
 * a size of its own, so nothing moves when the picture arrives.
 */
export default function Thumb({ src, alt = "", className = "object-cover object-top", ...props }) {
  return (
    <img
      src={productImageSources(src)?.card ?? src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={`h-full w-full ${className}`}
      {...props}
    />
  );
}
