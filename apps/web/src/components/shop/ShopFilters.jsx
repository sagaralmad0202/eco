import { useEffect, useState } from "react";
import Bone from "../skeletons/Bone";
import FilterChip from "./FilterChip";
import {
  DISCOUNT_STEPS,
  EMPTY_SELECTION,
  attributeLabel,
  attributeValueLabel,
  orderedAttributeValues,
  selectionCount,
  toggle,
  toggleAttribute,
} from "./filterState";

// Filter choices stay in a draft until the shopper presses Apply.

const Count = ({ n }) => (
  <span className="ms-auto ps-3 text-xs tabular-nums text-fg-tertiary">{n}</span>
);

function CheckboxOption({ label, checked, onToggle }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="flex min-h-11 w-full cursor-pointer items-center gap-4 rounded-lg px-4 py-2 text-left text-sm transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800/60 dark:focus-visible:outline-white"
    >
      <span
        aria-hidden="true"
        className={`flex size-5 shrink-0 items-center justify-center rounded border ${
          checked ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900" : "border-neutral-300 bg-white dark:border-neutral-600 dark:bg-neutral-900"
        }`}
      >
        {checked && (
          <svg viewBox="0 0 16 16" fill="none" className="size-3" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m3 8 3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span>{label}</span>
    </button>
  );
}

function SizeOptions({ facets, selection, onChange }) {
  if (!facets?.sizes?.length) return <Empty />;
  return (
    <div className="flex flex-col gap-4">
      {facets.sizes.map((group) => (
        <fieldset key={group.system}>
          {facets.sizes.length > 1 && <legend className="mb-2 text-xs font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {group.system === "ALPHA" ? "Size" : group.label}
          </legend>}
          <div className="flex flex-col gap-1">
            {group.values.map((v) => {
              const checked = selection.sizes.includes(v.value);
              return (
                <CheckboxOption
                  key={v.value}
                  label={v.label}
                  checked={checked}
                  onToggle={() => onChange({ ...selection, sizes: toggle(selection.sizes, v.value) })}
                />
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

function CategoryOptions({ items, selection, onChange }) {
  if (!items?.length) return <Empty />;
  return (
    <div className="flex flex-col gap-1">
      {items.map((item) => {
        const slugs = item.slugs ?? [item.slug];
        const checked = slugs.some((slug) => selection.categories.includes(slug));
        return (
          <CheckboxOption
            key={item.key ?? item.slug}
            label={item.name}
            checked={checked}
            onToggle={() => {
              const categories = checked
                ? selection.categories.filter((slug) => !slugs.includes(slug))
                : [...new Set([...selection.categories, ...slugs])];
              onChange({ ...selection, categories });
            }}
          />
        );
      })}
    </div>
  );
}

function selectedCategoryCount(items = [], selection) {
  return items.filter((item) => (item.slugs ?? [item.slug]).some((slug) => selection.categories.includes(slug))).length;
}

function ColourOptions({ facets, selection, onChange }) {
  if (!facets?.colors?.length) return <Empty />;
  return (
    <div className="flex flex-col gap-1">
      {facets.colors.map((c) => {
        const checked = selection.colors.includes(c.id);
        return (
          <CheckboxOption
            key={c.id}
            label={c.label}
            checked={checked}
            onToggle={() => onChange({ ...selection, colors: toggle(selection.colors, c.id) })}
          />
        );
      })}
    </div>
  );
}

/** One category-specific attribute (bag type, laptop fit, …) as checkboxes. */
function AttributeOptions({ facet, selection, onChange }) {
  const selected = selection.attrs?.[facet.key] ?? [];
  return (
    <div className="flex flex-col gap-1">
      {orderedAttributeValues(facet.key, facet.values).map((v) => (
        <CheckboxOption
          key={v.value}
          label={attributeValueLabel(v.value)}
          checked={selected.includes(v.value)}
          onToggle={() => onChange({ ...selection, attrs: toggleAttribute(selection.attrs, facet.key, v.value) })}
        />
      ))}
    </div>
  );
}

/** Facets for the attributes this listing can filter on, keeping any value already selected. */
function attributeFacets(facets, selection) {
  const known = facets?.attributes ?? [];
  const keys = new Set([...known.map((f) => f.key), ...Object.keys(selection.attrs ?? {})]);
  return [...keys].map((key) => {
    const facet = known.find((f) => f.key === key) ?? { key, values: [] };
    const shown = new Set(facet.values.map((v) => v.value));
    const missing = (selection.attrs?.[key] ?? []).filter((value) => !shown.has(value)).map((value) => ({ value, count: 0 }));
    return { key, values: [...facet.values, ...missing] };
  });
}

const attributeSelectionCount = (selection) =>
  Object.values(selection.attrs ?? {}).reduce((n, values) => n + values.length, 0);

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
            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white ${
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

function discountItems(facets, selection) {
  const count = (min) => facets?.discounts?.find((d) => d.min === min)?.count ?? 0;
  return DISCOUNT_STEPS.filter((d) => count(d) > 0 || selection.minDiscount === d).map((d) => ({
    id: d,
    label: `${d}% off or more`,
    count: count(d),
  }));
}

function PriceRangeOptions({ facets, selection, onChange }) {
  const minBound = 0;
  const maxBound = Math.max(
    1000,
    Math.ceil((facets?.price?.max ?? 0) / 500) * 500,
    Math.ceil(((selection.minPrice ?? 0) + 500) / 500) * 500,
    Math.ceil((selection.maxPrice ?? 0) / 500) * 500,
  );
  const minValue = Math.max(minBound, Math.min(selection.minPrice ?? minBound, maxBound - 1));
  const maxValue = Math.max(minValue + 1, Math.min(selection.maxPrice ?? maxBound, maxBound));
  const minPercent = ((minValue - minBound) / (maxBound - minBound)) * 100;
  const maxPercent = ((maxValue - minBound) / (maxBound - minBound)) * 100;
  const setRange = (nextMin, nextMax) => onChange({
    ...selection,
    minPrice: nextMin <= minBound ? null : nextMin,
    maxPrice: nextMax >= maxBound ? null : nextMax,
  });

  return (
    <div className="px-5 py-6">
      <h3 className="mb-4 text-base font-medium">Price</h3>
      <div className="relative my-5 h-1 w-full">
        <div className="absolute inset-0 rounded-full bg-neutral-200 dark:bg-neutral-700" />
        <div
          className="absolute h-full rounded-full bg-sky-300"
          style={{ left: `${minPercent}%`, width: `${maxPercent - minPercent}%` }}
        />
        <input
          type="range"
          min={minBound}
          max={maxBound}
          value={minValue}
          aria-label="Minimum price slider"
          onChange={(event) => setRange(Math.min(Number(event.target.value), maxValue - 1), maxValue)}
          className="price-range-input"
          style={{ zIndex: minValue > maxBound - 100 ? 5 : 3 }}
        />
        <input
          type="range"
          min={minBound}
          max={maxBound}
          value={maxValue}
          aria-label="Maximum price slider"
          onChange={(event) => setRange(minValue, Math.max(Number(event.target.value), minValue + 1))}
          className="price-range-input"
          style={{ zIndex: 4 }}
        />
      </div>
      <div className="mt-5 flex gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor="shop-min-price" className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300">Min price</label>
          <div className="flex items-center rounded-full bg-neutral-100 px-4 py-2 dark:bg-neutral-800">
            <span aria-hidden="true">₹</span>
            <input
              id="shop-min-price"
              type="number"
              min={minBound}
              max={maxValue - 1}
              value={minValue}
              onChange={(event) => {
                const value = event.target.value === "" ? minBound : Number(event.target.value);
                setRange(Math.max(minBound, Math.min(value, maxValue - 1)), maxValue);
              }}
              className="ml-1 min-w-0 w-full border-0 bg-transparent text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-white"
            />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="shop-max-price" className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300">Max price</label>
          <div className="flex items-center rounded-full bg-neutral-100 px-4 py-2 dark:bg-neutral-800">
            <span aria-hidden="true">₹</span>
            <input
              id="shop-max-price"
              type="number"
              min={minValue + 1}
              max={maxBound}
              value={maxValue}
              onChange={(event) => {
                const value = event.target.value === "" ? maxBound : Number(event.target.value);
                setRange(minValue, Math.max(minValue + 1, Math.min(value, maxBound)));
              }}
              className="ml-1 min-w-0 w-full border-0 bg-transparent text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function cloneSelection(selection) {
  return {
    ...selection,
    categories: [...(selection.categories ?? [])],
    colors: [...(selection.colors ?? [])],
    sizes: [...(selection.sizes ?? [])],
    attrs: Object.fromEntries(Object.entries(selection.attrs ?? {}).map(([key, values]) => [key, [...values]])),
  };
}

function Empty() {
  return <p className="text-sm text-neutral-500 dark:text-neutral-400">Nothing to filter by here yet.</p>;
}

const icons = {
  categories: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-[18px]" aria-hidden="true">
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </svg>
  ),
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
  more: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-[18px]" aria-hidden="true">
      <path d="M4 6h16M7 12h10m-7 6h4" strokeLinecap="round" />
    </svg>
  ),
};

function AppliedDropdown({ icon, label, count, isOpen, onToggle, onClose, onCancel, onApply, children }) {
  return (
    <FilterChip icon={icon} label={label} count={count} isOpen={isOpen} onToggle={onToggle} onClose={onClose}>
      <div className="flex max-h-[34rem] w-96 max-w-[calc(100vw-2rem)] flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        <div className="flex shrink-0 items-center justify-between rounded-b-2xl bg-neutral-50 p-5 dark:border-t dark:border-neutral-800 dark:bg-neutral-900">
          <button type="button" onClick={onCancel} className="-mx-3 cursor-pointer rounded-full px-4 py-2 text-sm font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white">
            Cancel
          </button>
          <button type="button" onClick={onApply} className="cursor-pointer rounded-full bg-neutral-900 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 dark:focus-visible:outline-white">
            Apply
          </button>
        </div>
      </div>
    </FilterChip>
  );
}

/** Desktop filters use the same staged dropdown pattern as the home catalogue. */
/** The size of the "Categories" button, until there are categories. */
const CategoriesSkeleton = () => <Bone className="h-11 w-[162px] rounded-full" />;

export function ShopFilterBar({ facets, selection, onChange, categoryItems = [], categoriesComing }) {
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState(() => cloneSelection(selection));
  const close = () => setOpen(null);
  const toggleOpen = (id) => {
    if (open === id) {
      close();
      return;
    }
    setDraft(cloneSelection(selection));
    setOpen(id);
  };
  const apply = () => {
    onChange(cloneSelection(draft));
    close();
  };
  const cancel = () => {
    setDraft(cloneSelection(selection));
    close();
  };

  const panels = [
    ...(categoryItems.length
      ? [{
          id: "categories",
          label: "Categories",
          count: selectedCategoryCount(categoryItems, selection),
          icon: icons.categories,
          content: <div className="space-y-1 px-5 py-5">
            <CategoryOptions items={categoryItems} selection={draft} onChange={setDraft} />
          </div>,
        }]
      : []),
    {
      id: "colour",
      label: "Colors",
      count: selection.colors.length,
      icon: icons.colour,
      content: <div className="space-y-1 px-5 py-5"><ColourOptions facets={facets} selection={draft} onChange={setDraft} /></div>,
    },
    {
      id: "size",
      label: "Sizes",
      count: selection.sizes.length,
      icon: icons.size,
      content: <div className="space-y-1 px-5 py-5"><SizeOptions facets={facets} selection={draft} onChange={setDraft} /></div>,
    },
    {
      id: "price",
      label: "Price",
      count: selection.minPrice != null || selection.maxPrice != null ? 1 : 0,
      icon: icons.price,
      content: <PriceRangeOptions facets={facets} selection={draft} onChange={setDraft} />,
    },
  ];
  const discounts = discountItems(facets, selection);
  const attributes = attributeFacets(facets, selection);
  if (discounts.length > 0 || attributes.length > 0) {
    panels.push({
      id: "more",
      label: "More filters",
      count: (selection.minDiscount ? 1 : 0) + attributeSelectionCount(selection),
      icon: icons.more,
      content: <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {attributes.map((facet) => (
          <section key={facet.key} className="px-5 py-5">
            <h3 className="mb-2 text-sm font-semibold">{attributeLabel(facet.key)}</h3>
            <AttributeOptions facet={facet} selection={draft} onChange={setDraft} />
          </section>
        ))}
        {discounts.length > 0 && (
          <section className="px-5 py-5">
            <h3 className="mb-2 text-sm font-semibold">Discount</h3>
            <RadioList
              items={discountItems(facets, draft)}
              selected={draft.minDiscount}
              onSelect={(minDiscount) => setDraft({ ...draft, minDiscount })}
            />
          </section>
        )}
      </div>,
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {categoriesComing && <CategoriesSkeleton />}
      {panels.map((panel) => (
        <AppliedDropdown
          key={panel.id}
          icon={panel.icon}
          label={panel.label}
          count={panel.count}
          isOpen={open === panel.id}
          onToggle={() => toggleOpen(panel.id)}
          onClose={close}
          onCancel={cancel}
          onApply={apply}
        >
          {panel.content}
        </AppliedDropdown>
      ))}
    </div>
  );
}

/** Mobile category filter follows the same draft, Cancel, Apply behavior. */
export function ShopCategoryDropdown({ categoryItems = [], categoriesComing, selection, onChange }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => cloneSelection(selection));
  if (!categoryItems.length) return categoriesComing ? <CategoriesSkeleton /> : null;
  const openDropdown = () => {
    setDraft(cloneSelection(selection));
    setOpen(true);
  };
  const close = () => setOpen(false);
  const apply = () => {
    onChange(cloneSelection(draft));
    close();
  };
  const cancel = () => {
    setDraft(cloneSelection(selection));
    close();
  };
  return (
    <AppliedDropdown
      icon={icons.categories}
      label="Categories"
      count={selectedCategoryCount(categoryItems, selection)}
      isOpen={open}
      onToggle={() => (open ? close() : openDropdown())}
      onClose={close}
      onCancel={cancel}
      onApply={apply}
    >
      <div className="space-y-1 px-5 py-5">
        <CategoryOptions items={categoryItems} selection={draft} onChange={setDraft} />
      </div>
    </AppliedDropdown>
  );
}

/** Mobile: product-filter changes remain a draft until Show products is pressed. */
export function ShopFilterDrawer({ open, ...props }) {
  // Mounted only while open, so every opening starts from the filters in use.
  return open ? <FilterDrawer {...props} /> : null;
}

function FilterDrawer({ onClose, facets, selection, onChange, categoryItems = [] }) {
  const [draft, setDraft] = useState(() => cloneSelection(selection));
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const total = facets?.total;
  const discounts = discountItems(facets, draft);
  const attributes = attributeFacets(facets, draft);
  const clearDraft = () => setDraft(cloneSelection(EMPTY_SELECTION));
  const applyDraft = () => {
    onChange(cloneSelection(draft));
    onClose();
  };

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
            <SizeOptions facets={facets} selection={draft} onChange={setDraft} />
          </section>
          <section>
            <h3 className="mb-3 font-semibold">Colors</h3>
            <ColourOptions facets={facets} selection={draft} onChange={setDraft} />
          </section>
          <section>
            <PriceRangeOptions facets={facets} selection={draft} onChange={setDraft} />
          </section>
          {attributes.map((facet) => (
            <section key={facet.key}>
              <h3 className="mb-3 font-semibold">{attributeLabel(facet.key)}</h3>
              <AttributeOptions facet={facet} selection={draft} onChange={setDraft} />
            </section>
          ))}
          {discounts.length > 0 && (
            <section>
              <h3 className="mb-3 font-semibold">Discount</h3>
              <RadioList items={discounts} selected={draft.minDiscount} onSelect={(minDiscount) => setDraft({ ...draft, minDiscount })} />
            </section>
          )}
        </div>

        <div className="flex gap-3 border-t border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <button
            type="button"
            onClick={clearDraft}
            disabled={selectionCount(draft, categoryItems) === 0}
            className="cursor-pointer rounded-full px-5 py-3 text-sm font-medium ring-1 ring-neutral-300 disabled:cursor-not-allowed disabled:opacity-40 dark:ring-neutral-700"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={applyDraft}
            className="flex-1 cursor-pointer rounded-full bg-neutral-900 px-5 py-3 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
          >
            {total == null ? "Show products" : `Show ${total} ${total === 1 ? "product" : "products"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
