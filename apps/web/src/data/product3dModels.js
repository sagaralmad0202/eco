// 3D models for the product page's free-rotate viewer.
//
// Put .glb files in public/models/ and list them here by product slug and
// colour name (exactly as the colour swatch shows it). A product or colour
// with no entry falls back to the photo-based 360° spin.
//
// Tips for the files:
// - Format: binary glTF (.glb), garment on a model or mannequin, facing +Z.
// - Size: aim for under ~5 MB. Compress with Draco or Meshopt
//   (e.g. `npx gltf-transform optimize in.glb out.glb`).
// - One file per colour. Use `default` only if one model fits every colour.
//
// Example:
//   "sage-ribbed-tank-top": {
//     colours: {
//       Sage: "/models/sage-ribbed-tank-top-sage.glb",
//       Mustard: "/models/sage-ribbed-tank-top-mustard.glb",
//     },
//   },
export const product3dModels = {};

/**
 * In development, preview any .glb on any product page without editing this
 * file: add `?model3d=/models/my-file.glb` (or a full URL) to the page URL.
 */
function devOverride() {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("model3d");
}

export function model3dFor(product, colourName) {
  const override = devOverride();
  if (override) return override;
  const entry = product?.slug ? product3dModels[product.slug] : null;
  if (!entry) return null;
  return (colourName && entry.colours?.[colourName]) || entry.default || null;
}
