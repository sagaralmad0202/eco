/** The first photo in this variant's colour, or the main one of its product when no photo shows that colour. */
function variantPhoto({ colorName, product }) {
  const own = product.images.find((image) => image.colorName && image.colorName === colorName);
  return own?.url || product.image || product.images[0]?.url || null;
}

module.exports = variantPhoto;
