import { useEffect, useState } from "react";
import FilterChip from "../collection/FilterChip";
import { swatchStyle, MULTICOLOUR_SWATCH } from "../../utils/productAdapter";
import { DISCOUNT_STEPS, PRICE_BUCKETS, selectionCount, toggle } from "./filterState";

// Filters for the shop grid. Every choice applies straight away and every
// option shows how many styles it would leave (the backend counts each facet
// without its own filter, so choosing "M" still shows how many come in "L").
// Options with nothing to show are left out, unless already chosen.

const Count = ({ n }) => (
  <span className="ms-auto ps-3 text-xs tabular-nums text-neutral-400 dark:text-neutral-500">{n}</span>
);

function SizeOptions({ facets, selection, onChange }) {
  if (!facets?.sizes?.length) return <Empty />;
  return (
    <div className="flex flex-col gap-5">
      {facets.sizes.map((group) => (
        <fieldset key={group.system}>
          <legend className="mb-2.5 text-xs font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {group.system === "ALPHA" ? "Size" : group.label}
          </legend>
          <div className="flex flex-wrap gap-2">
            {group.values.map((v) => {
              const checked = selection.sizes.includes(v.value);
              return (
                <button
                  key={v.value}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={`${v.label}, ${v.count} ${v.count === 1 ? "style" : "styles"}`}
                  onClick={() => onChange({ ...selection, sizes: toggle(selection.sizes, v.value) })}
                  className={`flex h-9 min-w-12 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                    checked
                      ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                      : "ring-1 ring-inset ring-neutral-200 hover:bg-neutral-50 dark:ring-neutral-700 dark:hover:bg-neutral-800"
                  }`}
                >
                  {v.label}
                  <span className={`text-xs tabular-nums ${checked ? "opacity-70" : "text-neutral-400"}`}>{v.count}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

function ColourOptions({ facets, selection, onChange }) {
  if (!facets?.colors?.length) return <Empty />;
  return (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
      {facets.colors.map((c) => {
        const checked = selection.colors.includes(c.id);
        const swatch = c.id === "multicolour" ? MULTICOLOUR_SWATCH : c.hex ?? "#B8B8B8";
        return (
          <button
            key={c.id}
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={`${c.label}, ${c.count} ${c.count === 1 ? "style" : "styles"}`}
            onClick={() => onChange({ ...selection, colors: toggle(selection.colors, c.id) })}
            className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
              checked ? "bg-neutral-100 font-semibold dark:bg-neutral-800" : "hover:bg-neutral-50 dark:hover:bg-neutral-800/60"
            }`}
          >
            <span
              aria-hidden="true"
              className={`size-5 shrink-0 rounded-full ring-1 ring-neutral-900/15 dark:ring-white/20 ${checked ? "ring-2 ring-offset-2 ring-neutral-900 dark:ring-white dark:ring-offset-neutral-900" : ""}`}
              style={swatchStyle(swatch)}
            />
            <span>{c.label}</span>
            <Count n={c.count} />
          </button>
        );
      })}
    </div>
  );
}

function RadioList({ items, selected, onSelect }) {
  if (!items.length) return <Empty />;
  return (
    <div role="radiogroup" className="flex flex-col gap-1">
      {items.map((item) => {
        const checked = selected === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onSelect(checked ? null : item.id)}
            className={`flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
              checked ? "bg-neutral-100 font-semibold dark:bg-neutral-800" : "hover:bg-neutral-50 dark:hover:bg-neutral-800/60"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${
                checked ? "border-neutral-900 dark:border-white" : "border-neutral-300 dark:border-neutral-600"
              }`}
            >
              {checked && <span className="size-2 rounded-full bg-neutral-900 dark:bg-white" />}
            </span>
            <span>{item.label}</span>
            <Count n={item.count} />
          </button>
        );
      })}
    </div>
  );
}

function priceItems(facets, selection) {
  const count = (id) => facets?.price?.buckets?.find((b) => b.id === id)?.count ?? 0;
  return PRICE_BUCKETS.filter((b) => count(b.id) > 0 || selection.price === b.id).map((b) => ({
    id: b.id,
    label: b.label,
    count: count(b.id),
  }));
}

function discountItems(facets, selection) {
  const count = (min) => facets?.discounts?.find((d) => d.min === min)?.count ?? 0;
  return DISCOUNT_STEPS.filter((d) => count(d) > 0 || selection.minDiscount === d).map((d) => ({
    id: d,
    label: `${d}% off or more`,
    count: count(d),
  }));
}

function Empty() {
  return <p className="text-sm text-neutral-500 dark:text-neutral-400">Nothing to filter by here yet.</p>;
}

function StockToggle({ selection, onChange, facets }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={selection.inStock}
      onClick={() => onChange({ ...selection, inStock: !selection.inStock })}
      className={`flex h-10 cursor-pointer items-center gap-2.5 rounded-full px-4 text-sm font-medium ring-inset transition-all ${
        selection.inStock ? "ring-2 ring-black dark:ring-white" : "ring-1 ring-black hover:ring-neutral-400 dark:ring-white"
      } bg-white text-neutral-700 dark:bg-neutral-900 dark:text-neutral-200`}
    >
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 rounded-full transition-colors ${selection.inStock ? "bg-neutral-900 dark:bg-white" : "bg-neutral-200 dark:bg-neutral-700"}`}
      >
        <span
          className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all dark:bg-neutral-900 ${selection.inStock ? "left-[18px]" : "left-0.5"}`}
        />
      </span>
      In stock only
      {facets && <span className="text-xs tabular-nums text-neutral-400">{facets.inStock}</span>}
    </button>
  );
}

const icons = {
  size: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-[18px]" aria-hidden="true">
      <path d="M3 7h18M3 12h18M3 17h12" strokeLinecap="round" />
    </svg>
  ),
  colour: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-[18px]" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 0 0 18" fill="currentColor" />
    </svg>
  ),
  price: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-[18px]" aria-hidden="true">
      <path d="M7 5h10M7 9h10M7 5c4 0 6 1.5 6 4s-2 4-6 4l7 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  discount: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-[18px]" aria-hidden="true">
      <path d="M19 5 5 19" strokeLinecap="round" />
      <circle cx="7" cy="7" r="2.5" />
      <circle cx="17" cy="17" r="2.5" />
    </svg>
  ),
};

/** Desktop: one popover per filter, plus the in-stock switch. */
export function ShopFilterBar({ facets, selection, onChange }) {
  const [open, setOpen] = useState(null);
  const toggleOpen = (id) => setOpen((current) => (current === id ? null : id));
  const close = () => setOpen(null);

  const panels = [
    {
      id: "size",
      label: "Size",
      count: selection.sizes.length,
      width: "w-[22rem]",
      body: <SizeOptions facets={facets} selection={selection} onChange={onChange} />,
    },
    {
      id: "colour",
      label: "Colour",
      count: selection.colors.length,
      width: "w-[26rem]",
      body: <ColourOptions facets={facets} selection={selection} onChange={onChange} />,
    },
    {
      id: "price",
      label: "Price",
      count: selection.price ? 1 : 0,
      width: "w-72",
      body: (
        <RadioList
          items={priceItems(facets, selection)}
          selected={selection.price}
          onSelect={(price) => onChange({ ...selection, price })}
        />
      ),
    },
  ];
  if (discountItems(facets, selection).length) {
    panels.push({
      id: "discount",
      label: "Discount",
      count: selection.minDiscount ? 1 : 0,
      width: "w-72",
      body: (
        <RadioList
          items={discountItems(facets, selection)}
          selected={selection.minDiscount}
          onSelect={(minDiscount) => onChange({ ...selection, minDiscount })}
        />
      ),
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {panels.map((panel) => (
        <FilterChip
          key={panel.id}
          icon={icons[panel.id]}
          label={panel.label}
          count={panel.count}
          isOpen={open === panel.id}
          onToggle={() => toggleOpen(panel.id)}
          onClose={close}
        >
          <div className={`${panel.width} max-h-[26rem] overflow-y-auto p-5`}>{panel.body}</div>
        </FilterChip>
      ))}
      <StockToggle selection={selection} onChange={onChange} facets={facets} />
    </div>
  );
}

/** Mobile: every filter in one sheet. Choices apply as they are made. */
export function ShopFilterDrawer({ open, onClose, facets, selection, onChange, onClear }) {
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  const total = facets?.total;
  const prices = priceItems(facets, selection);
  const discounts = discountItems(facets, selection);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end lg:hidden">
      <button type="button" aria-label="Close filters" className="absolute inset-0 bg-neutral-900/50" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shop-filters-title"
        className="relative flex max-h-[90dvh] flex-col rounded-t-3xl bg-white shadow-xl dark:bg-neutral-900"
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <h2 id="shop-filters-title" className="text-lg font-semibold">Filters</h2>
          <button type="button" onClick={onClose} aria-label="Close filters" className="-me-2 cursor-pointer rounded-full p-2 hover:bg-neutral-100 dark:hover:bg-neutral-800">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5" aria-hidden="true">
              <path d="M6 18 18 6M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="flex-1 space-y-8 overflow-y-auto px-5 py-6">
          <section>
            <h3 className="mb-3 font-semibold">Size</h3>
            <SizeOptions facets={facets} selection={selection} onChange={onChange} />
          </section>
          <section>
            <h3 className="mb-3 font-semibold">Colour</h3>
            <ColourOptions facets={facets} selection={selection} onChange={onChange} />
          </section>
          <section>
            <h3 className="mb-3 font-semibold">Price</h3>
            <RadioList items={prices} selected={selection.price} onSelect={(price) => onChange({ ...selection, price })} />
          </section>
          {discounts.length > 0 && (
            <section>
              <h3 className="mb-3 font-semibold">Discount</h3>
              <RadioList items={discounts} selected={selection.minDiscount} onSelect={(minDiscount) => onChange({ ...selection, minDiscount })} />
            </section>
          )}
          <StockToggle selection={selection} onChange={onChange} facets={facets} />
        </div>

        <div className="flex gap-3 border-t border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <button
            type="button"
            onClick={onClear}
            disabled={selectionCount(selection) === 0}
            className="cursor-pointer rounded-full px-5 py-3 text-sm font-medium ring-1 ring-neutral-300 disabled:cursor-not-allowed disabled:opacity-40 dark:ring-neutral-700"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 cursor-pointer rounded-full bg-neutral-900 px-5 py-3 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
          >
            {total == null ? "Show products" : `Show ${total} ${total === 1 ? "product" : "products"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
