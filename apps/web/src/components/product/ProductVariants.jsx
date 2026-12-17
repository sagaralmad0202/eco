import { useId, useState } from "react";
import SizeChartModal from "./SizeChartModal";
import { DEFAULT_APPAREL_SIZE_CHART } from "../../utils/defaultSizeChart";
import { swatchColor, swatchStyle } from "../../utils/productAdapter";

/**
 * Colour and size pickers for a garment, from the backend's structured
 * options. Colours are the merchant's shade names; sizes are grouped by size
 * system (Size, Waist, UK dress size...). A size that exists but is sold out
 * in the chosen colour stays visible and is disabled, so shoppers can see the
 * full run; a size the colour doesn't come in at all is left out.
 *
 * Sizes are identified by their display label and sizing system.
 */
export default function ProductVariants({
  product,
  selectedColor,
  onColorChange,
  selectedSize,
  onSizeChange,
}) {
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const id = useId();

  const variants = (product?.variants ?? []).filter((v) => v.isActive !== false);
  const colours = product?.colorOptions ?? [];
  const groups = product?.sizeGroups ?? [];

  const inColour = (v) => !selectedColor || v.colorName === selectedColor;
  const matches = (v, label, system) => inColour(v) && v.size === label && (v.sizeSystem || "UNSPECIFIED") === system;

  const sizeCount = groups.reduce((n, g) => n + g.values.length, 0);
  const onlyOneSize = sizeCount === 1 && groups[0]?.system === "ONE_SIZE";
  // One-size accessories: the measurements stand in for a size chart
  // (bag dimensions and capacity; eyewear lens, bridge and temple sizes).
  const attrs = product?.attributes ?? {};
  const oneSizeNote = [
    attrs.dimensions,
    attrs.capacity,
    attrs.lensWidth && `Lens ${attrs.lensWidth}`,
    attrs.bridgeWidth && `Bridge ${attrs.bridgeWidth}`,
    attrs.templeLength && `Temple ${attrs.templeLength}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col gap-y-8">
      {colours.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="text-[length:var(--type-base)] font-medium">
            Colour
            {selectedColor && (
              <span key={selectedColor} className="pdp-swap-in ms-2 font-normal text-neutral-500 dark:text-neutral-400">{selectedColor}</span>
            )}
          </legend>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {colours.map((colour) => {
              const checked = selectedColor === colour.name;
              return (
                <label
                  key={colour.name}
                  title={colour.inStock === false ? `${colour.name} — sold out` : colour.name}
                  className={`pdp-swatch relative grid size-9 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 ${
                    checked
                      ? "ring-2 ring-neutral-900 ring-offset-2 dark:ring-neutral-200 dark:ring-offset-neutral-900"
                      : "ring-0 ring-transparent ring-offset-0"
                  } ${colour.inStock === false ? "opacity-60" : ""}`}
                >
                  <input
                    className="sr-only"
                    type="radio"
                    name={`${id}-colour`}
                    checked={checked}
                    onChange={() => onColorChange(colour.name)}
                  />
                  <span className="sr-only">{colour.name}{colour.inStock === false ? ", sold out" : ""}</span>
                  <span
                    aria-hidden="true"
                    className={`pdp-swatch-dot absolute inset-0.5 rounded-full ring-1 ring-neutral-900/10 dark:ring-white/15 ${checked ? "scale-90" : ""}`}
                    style={swatchStyle(swatchColor(colour))}
                  />
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Nothing to choose, but shoppers still need to know it is one size
          (dhotis, mundus, veshtis, lungis, most accessories). */}
      {onlyOneSize && (
        <div>
          <p className="text-[length:var(--type-base)] font-medium">
            Size
            <span className="ms-2 font-normal text-neutral-500 dark:text-neutral-400">
              {groups[0].values[0]?.label || "One Size"}
            </span>
          </p>
          {oneSizeNote && (
            <p className="mt-1 text-[length:var(--type-sm)] text-neutral-500 dark:text-neutral-400">
              {oneSizeNote}
            </p>
          )}
        </div>
      )}

      {!onlyOneSize &&
        groups.map((group) => {
          const values = group.values.filter(({ label }) => variants.some((v) => matches(v, label, group.system)));
          if (!values.length) return null;
          const labelId = `${id}-size-label-${group.system}`;
          return (
            <div key={group.system} role="radiogroup" aria-labelledby={labelId}>
              <div className="flex justify-between text-[length:var(--type-base)] font-medium">
                <p id={labelId}>{group.system === "ALPHA" ? "Size" : group.label}</p>
                <button
                  type="button"
                  onClick={() => setSizeChartOpen(true)}
                  className="cursor-pointer font-medium underline underline-offset-4 hover:text-neutral-600 focus-visible:outline-2 focus-visible:outline-offset-4 dark:hover:text-neutral-300"
                >
                  Size chart
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {values.map(({ label }) => {
                  const buyable = variants.some((v) => matches(v, label, group.system) && (v.inStock ?? v.stock > 0));
                  const checked = selectedSize?.label === label && selectedSize.system === group.system;
                  return (
                    <label
                      key={label}
                      title={buyable ? label : `${label} — sold out`}
                      className={`relative flex h-10 items-center justify-center rounded-lg px-1 text-[length:var(--type-base)] font-medium select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 sm:h-11 ${
                        buyable
                          ? "cursor-pointer text-neutral-900 hover:bg-neutral-50 dark:text-neutral-200 dark:hover:bg-neutral-700"
                          : "cursor-not-allowed text-neutral-400 line-through dark:text-neutral-500"
                      } ${
                        checked
                          ? "ring-2 ring-neutral-900 dark:ring-neutral-200"
                          : "ring-1 ring-neutral-200 dark:ring-neutral-600"
                      }`}
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        name={`${id}-size`}
                        data-size-option
                        checked={checked}
                        disabled={!buyable}
                        onChange={() => onSizeChange({ label, system: group.system })}
                      />
                      {label}
                      {!buyable && <span className="sr-only">, sold out</span>}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}

      <SizeChartModal
        isOpen={sizeChartOpen}
        onClose={() => setSizeChartOpen(false)}
        chart={product?.sizeChart ?? DEFAULT_APPAREL_SIZE_CHART}
        productName={product?.name}
        isGeneric={!product?.sizeChart}
      />
    </div>
  );
}
