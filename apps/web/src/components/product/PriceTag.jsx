import { formatInrShort } from "../../utils/currency";
import { discountPercent, isHotDeal } from "../../utils/pricing";

// `now` sizes the selling price; on cards and bag lines the percentage and
// the original price (`rest`) sit a step smaller.
const SIZES = {
  // Product page
  lg: { now: "text-[length:var(--type-3xl)]", rest: "", gap: "gap-x-3", from: "me-1.5 text-[length:var(--type-base)]", deal: "mb-2" },
  // Quick view
  md: { now: "text-[length:var(--type-2xl)]", rest: "", gap: "gap-x-2.5", from: "me-1 text-[length:var(--type-sm)]", deal: "mb-1.5" },
  // Product cards and rails
  sm: { now: "text-[length:var(--type-md)]", rest: "text-[length:var(--type-base)]", gap: "gap-x-2", from: "me-1 text-[length:var(--type-sm)]", deal: "mb-1" },
  // Bag and checkout lines
  xs: { now: "text-[length:var(--type-base)]", rest: "text-[length:var(--type-sm)]", gap: "gap-x-1.5", from: "me-1 text-[length:var(--type-sm)]", deal: "mb-1" },
};

/** The green label a saving of HOT_DEAL_MIN_PERCENT or more earns. */
export function HotDealBadge({ className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded bg-green-700 px-2 py-0.5 text-[length:var(--type-sm)] leading-5 font-bold text-white ${className}`}
    >
      Hot Deal
    </span>
  );
}

/**
 * The one way the store shows a price (DESIGN.md §8.4), as Indian marketplaces
 * do: "↓73%  4,899  ₹1,303". The percentage and the struck-through original
 * price appear only for a real saving: the variant's own original price
 * (compareAtPrice, the MRP) above what the shopper pays.
 *
 * - size: "lg" product page, "md" quick view, "sm" cards, "xs" bag lines
 * - showDeal: adds the "Hot Deal" label when the saving earns it
 * - from: "From ₹X" when sizes are priced differently
 * - align: "end" for prices in a right-hand column
 *
 * Screen readers get one sentence ("₹1,303, 73% off the original price of
 * ₹4,899") instead of three separate numbers.
 */
export default function PriceTag({ price, originalPrice, size = "sm", showDeal = false, from = false, align = "start", className = "" }) {
  const s = SIZES[size] ?? SIZES.sm;
  const now = formatInrShort(price);
  const percent = discountPercent(price, originalPrice);
  const was = percent ? formatInrShort(originalPrice) : null;
  const justify = align === "end" ? "justify-end" : "";

  return (
    <div className={className}>
      {showDeal && isHotDeal(percent) && (
        <div className={`flex ${justify} ${s.deal}`}>
          <HotDealBadge />
        </div>
      )}
      <div aria-hidden="true" className={`flex flex-wrap items-baseline gap-y-0.5 leading-tight tracking-tight ${s.gap} ${s.now} ${justify}`}>
        {percent && (
          <>
            <span className={`inline-flex items-center gap-0.5 font-bold text-green-700 dark:text-green-400 ${s.rest}`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-[0.75em] shrink-0">
                <path d="M12 4v16M5.5 13.5 12 20l6.5-6.5" />
              </svg>
              {percent}%
            </span>
            <s className={`font-normal text-fg-tertiary line-through decoration-[1.5px] ${s.rest}`}>{was.replace("₹", "")}</s>
          </>
        )}
        <span className="font-bold text-neutral-900 dark:text-neutral-50">
          {from && <span className={`font-medium ${s.from}`}>From</span>}
          {now}
        </span>
      </div>
      <span className="sr-only">
        {`${from ? "From " : ""}${now}${percent ? `, ${percent}% off the original price of ${was}` : ""}`}
      </span>
    </div>
  );
}
