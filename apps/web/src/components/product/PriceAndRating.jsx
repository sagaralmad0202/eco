import { formatInrShort } from "../../utils/currency";
import { discountPercent } from "../../utils/pricing";
import { TAX_NOTE } from "../../utils/storePolicy";

const STAR_PATH =
  "M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z";

const SEAL_PATH =
  "M12 1L13.81 2.88L16.21 1.84L17.17 4.27L19.78 4.22L19.73 6.83L22.16 7.79L21.12 10.19L23 12L21.12 13.81L22.16 16.21L19.73 17.17L19.78 19.78L17.17 19.73L16.21 22.16L13.81 21.12L12 23L10.19 21.12L7.79 22.16L6.83 19.73L4.22 19.78L4.27 17.17L1.84 16.21L2.88 13.81L1 12L2.88 10.19L1.84 7.79L4.27 6.83L4.22 4.22L6.83 4.27L7.79 1.84L10.19 2.88Z";

/** "★ 4.0  1 review": the average rating and an underlined link to the reviews. */
export function RatingChip({ rating, reviews }) {
  const average = Number(rating);
  const count = Number(reviews);
  const hasReviews = average > 0 && count > 0;
  return (
    <span className="inline-flex items-center gap-2 text-[length:var(--type-md)] leading-6">
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-4 ${hasReviews ? "text-neutral-900 dark:text-neutral-100" : "text-neutral-400"}`}>
        <path
          fill={hasReviews ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth={hasReviews ? 0 : 1.5}
          strokeLinejoin="round"
          d={STAR_PATH}
        />
      </svg>
      {hasReviews && <span className="font-semibold text-neutral-900 dark:text-neutral-100">{average.toFixed(1)}</span>}
      <a
        href="#reviews"
        aria-label={hasReviews ? `Rated ${average.toFixed(1)} out of 5 from ${count} ${count === 1 ? "review" : "reviews"}` : undefined}
        className="text-neutral-600 underline decoration-neutral-400 decoration-1 underline-offset-4 transition-colors hover:text-neutral-900 hover:decoration-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 dark:text-neutral-400 dark:hover:text-neutral-100"
      >
        {hasReviews ? `${count.toLocaleString("en-IN")} ${count === 1 ? "review" : "reviews"}` : "No reviews yet"}
      </a>
    </span>
  );
}

const STOCK_TONES = {
  ok: "text-green-700 dark:text-green-400",
  low: "text-amber-700 dark:text-amber-400",
  out: "text-red-600 dark:text-red-400",
};

const STOCK_ICONS = {
  ok: "M4.5 12.75l6 6 9-13.5",
  low: "M12 8v4.5m0 3.75h.008M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  out: "M6 18L18 6M6 6l12 12",
};

/** "✓ In stock" in green; amber or red with their own icon otherwise. */
export function StockStatus({ label, tone }) {
  const colour = STOCK_TONES[tone] ?? STOCK_TONES.ok;
  const icon = STOCK_ICONS[tone] ?? STOCK_ICONS.ok;
  return (
    <p role="status" className={`flex items-center gap-1.5 text-[length:var(--type-md)] font-semibold ${colour}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4 shrink-0">
        <path d={icon} />
      </svg>
      {label}
    </p>
  );
}

function SealPercentIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0 text-green-700 dark:text-green-500">
      <path d={SEAL_PATH} fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M15.2 8.8L8.8 15.2" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="9.4" cy="9.4" r="1.35" fill="#fff" />
      <circle cx="14.6" cy="14.6" r="1.35" fill="#fff" />
    </svg>
  );
}

const BANNER =
  "mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg bg-emerald-50 px-3.5 py-2.5 text-[length:var(--type-md)] text-neutral-800 dark:bg-emerald-950/50 dark:text-neutral-200";

/**
 * The product page price, as in the design:
 *   ₹417  ̶₹̶9̶4̶9̶  56% off
 *   Inclusive of all taxes
 *   You save ₹532
 * The struck price, percentage and saving come only from the priced variant's
 * own original price (compareAtPrice, the MRP). `offer` is the automatic offer
 * checkout applies to one of this item ({ code, discount } from the server),
 * shown below as "₹250 off applied for you".
 */
export function PriceBlock({ price, mrp, startsAt, offer, className = "" }) {
  const current = Number(price);
  const percent = discountPercent(current, mrp);
  const offerOff = !startsAt && offer ? Number(offer.discount) : 0;
  const now = formatInrShort(current);
  const was = percent ? formatInrShort(mrp) : null;
  const saved = percent ? formatInrShort(Number(mrp) - current) : null;

  return (
    <div className={className}>
      <div aria-hidden="true" className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[length:var(--type-4xl)] leading-none font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
          {startsAt && <span className="me-1.5 text-[length:var(--type-md)] font-medium tracking-normal">From</span>}
          {now}
        </span>
        {percent && (
          <>
            <s className="text-[length:var(--type-xl)] font-normal text-neutral-500 decoration-[1.5px] dark:text-neutral-400">{was}</s>
            <span className="text-[length:var(--type-xl)] font-semibold text-green-700 dark:text-green-400">{percent}% off</span>
          </>
        )}
      </div>
      <p className="sr-only">
        {`${startsAt ? "From " : ""}${now}${percent ? `, ${percent}% off the original price of ${was}` : ""}`}
      </p>
      <p className="mt-2 text-[length:var(--type-sm)] text-neutral-500 dark:text-neutral-400">{TAX_NOTE}</p>
      {saved && (
        <p className="mt-3 text-[length:var(--type-md)] text-neutral-600 dark:text-neutral-400">You save {saved}</p>
      )}
      {offerOff > 0 && (
        <p className={BANNER}>
          <SealPercentIcon />
          <span>
            <strong className="font-semibold">{formatInrShort(offerOff)} off</strong> applied for you
          </span>
          <span className="ms-auto text-[length:var(--type-sm)] text-neutral-600 dark:text-neutral-400">
            {formatInrShort(Math.max(0, current - offerOff))} after offer
          </span>
        </p>
      )}
    </div>
  );
}
