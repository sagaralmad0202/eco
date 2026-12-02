import { useState } from "react";
import SizeChartModal from "./SizeChartModal";
import { swatchColor, swatchStyle } from "../../utils/productAdapter";

/**
 * Colour and size pickers for a garment, from the backend's structured
 * options. Colours are the merchant's shade names; sizes are grouped by size
 * system (Size, Waist, UK dress size...). A size that exists but is sold out
 * in the chosen colour stays visible and is disabled, so shoppers can see the
 * full run; a size the colour doesn't come in at all is left out.
 *
 * Controlled: the parent owns `selectedColor` and `selectedSize` (names).
 */
export default function ProductVariants({
  product,
  selectedColor,
  onColorChange,
  selectedSize,
  onSizeChange,
}) {
  const [sizeChartOpen, setSizeChartOpen] = useState(false);

  const variants = (product?.variants ?? []).filter((v) => v.isActive !== false);
  const colours = product?.colorOptions ?? [];
  const groups = product?.sizeGroups ?? [];

  const inColour = (v) => !selectedColor || !v.colorName || v.colorName === selectedColor;
  const sizeExists = (size) => variants.some((v) => inColour(v) && v.size === size);
  const sizeBuyable = (size) =>
    variants.some((v) => inColour(v) && v.size === size && (v.inStock ?? v.stock > 0));

  const sizeCount = groups.reduce((n, g) => n + g.values.length, 0);
  const onlyOneSize = sizeCount === 1 && groups[0]?.system === "ONE_SIZE";

  return (
    <div className="flex flex-col gap-y-8">
      {colours.length > 0 && (
        <div role="radiogroup" aria-labelledby="colour-label">
          <p id="colour-label" className="text-sm font-medium">
            Colour
            {selectedColor && (
              <span className="ms-2 font-normal text-neutral-500 dark:text-neutral-400">{selectedColor}</span>
            )}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {colours.map((colour) => {
              const checked = selectedColor === colour.name;
              return (
                <button
                  key={colour.name}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={colour.inStock ? colour.name : `${colour.name}, sold out`}
                  title={colour.inStock ? colour.name : `${colour.name} — sold out`}
                  onClick={() => onColorChange(colour.name)}
                  className={`relative size-9 cursor-pointer rounded-full ${
                    checked ? "ring-2 ring-neutral-900 ring-offset-2 dark:ring-neutral-200 dark:ring-offset-neutral-900" : ""
                  } ${colour.inStock ? "" : "opacity-50"}`}
                >
                  <span
                    className="absolute inset-0.5 rounded-full ring-1 ring-neutral-900/10 dark:ring-white/15"
                    style={swatchStyle(swatchColor(colour))}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!onlyOneSize &&
        groups.map((group) => {
          const values = group.values.filter((v) => sizeExists(v.label));
          if (!values.length) return null;
          const labelId = `size-label-${group.system}`;
          return (
            <div key={group.system} role="radiogroup" aria-labelledby={labelId}>
              <div className="flex justify-between text-sm font-medium">
                <p id={labelId}>{group.system === "ALPHA" ? "Size" : group.label}</p>
                {product?.sizeChart && (
                  <button
                    type="button"
                    onClick={() => setSizeChartOpen(true)}
                    className="cursor-pointer font-medium text-sky-600 hover:text-sky-500 focus:outline-none dark:text-sky-400"
                  >
                    Size chart
                  </button>
                )}
              </div>
              <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {values.map(({ label }) => {
                  const buyable = sizeBuyable(label);
                  const checked = selectedSize === label;
                  return (
                    <button
                      key={label}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      aria-disabled={!buyable}
                      aria-label={buyable ? label : `${label}, sold out`}
                      title={buyable ? label : `${label} — sold out`}
                      onClick={() => buyable && onSizeChange(label)}
                      className={`relative flex h-10 items-center justify-center rounded-lg px-1 text-sm font-medium select-none sm:h-11 ${
                        buyable
                          ? "cursor-pointer text-neutral-900 hover:bg-neutral-50 dark:text-neutral-200 dark:hover:bg-neutral-700"
                          : "cursor-not-allowed text-neutral-400 line-through dark:text-neutral-500"
                      } ${
                        checked
                          ? "ring-2 ring-neutral-900 dark:ring-neutral-200"
                          : "ring-1 ring-neutral-200 dark:ring-neutral-600"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

      {product?.sizeChart && (
        <SizeChartModal
          isOpen={sizeChartOpen}
          onClose={() => setSizeChartOpen(false)}
          chart={product.sizeChart}
        />
      )}
    </div>
  );
}
