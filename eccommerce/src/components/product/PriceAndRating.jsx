import { formatInrShort } from "../../utils/currency";

const STAR_PATH =
  "M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z";

const SEAL_PATH =
  "M12 1L13.81 2.88L16.21 1.84L17.17 4.27L19.78 4.22L19.73 6.83L22.16 7.79L21.12 10.19L23 12L21.12 13.81L22.16 16.21L19.73 17.17L19.78 19.78L17.17 19.73L16.21 22.16L13.81 21.12L12 23L10.19 21.12L7.79 22.16L6.83 19.73L4.22 19.78L4.27 17.17L1.84 16.21L2.88 13.81L1 12L2.88 10.19L1.84 7.79L4.27 6.83L4.22 4.22L6.83 4.27L7.79 1.84L10.19 2.88Z";

/** "4.3 ★ | 12": the average rating and review count, linking to the reviews. */
export function RatingChip({ rating, reviews }) {
  const average = Number(rating);
  const count = Number(reviews);
  if (!(average > 0 && count > 0)) {
    return (
      <a
        href="#reviews"
        className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-100 px-2.5 py-1.5 text-[length:var(--type-base)] leading-5 text-neutral-600 transition-colors hover:bg-neutral-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="size-4 text-neutral-400">
          <path strokeLinejoin="round" d={STAR_PATH} />
        </svg>
        No reviews yet
      </a>
    );
  }
  return (
    <a
      href="#reviews"
      aria-label={`Rated ${average.toFixed(1)} out of 5 from ${count} ${count === 1 ? "review" : "reviews"}`}
      className="inline-flex items-center gap-2 rounded-lg bg-neutral-100 px-2.5 py-1.5 text-[length:var(--type-base)] leading-5 transition-colors hover:bg-neutral-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-neutral-800 dark:hover:bg-neutral-700"
    >
      <span className="inline-flex items-center gap-1 font-semibold text-neutral-900 dark:text-neutral-100">
        {average.toFixed(1)}
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-4 text-green-700 dark:text-green-400">
          <path fillRule="evenodd" clipRule="evenodd" d={STAR_PATH} />
        </svg>
      </span>
      <span aria-hidden="true" className="h-4 w-px bg-neutral-300 dark:bg-neutral-600" />
      <span className="text-neutral-500 dark:text-neutral-400">{count.toLocaleString("en-IN")}</span>
    </a>
  );
}

const STOCK_TONES = {
  ok: { dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400" },
  low: { dot: "bg-amber-500", text: "text-amber-700 dark:text-amber-400" },
  out: { dot: "bg-red-500", text: "text-red-600 dark:text-red-400" },
};

export function StockStatus({ label, tone }) {
  const colours = STOCK_TONES[tone] ?? STOCK_TONES.ok;
  return (
    <p role="status" className="flex items-center gap-1.5 text-[length:var(--type-sm)] font-semibold">
      <span aria-hidden="true" className={`inline-block size-2 rounded-full ${colours.dot}`} />
      <span className={colours.text}>{label}</span>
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
 * "↓66% 3,999 ₹1,350". The discount and saving come only from the selected
 * variant's own compare-at price, rounded down so the claim is never overstated.
 * `offer` is the automatic offer checkout applies to one of this item
 * ({ code, discount } from the server), shown as "₹250 off applied for you".
 */
export function PriceBlock({ price, mrp, startsAt, offer, className = "" }) {
  const current = Number(price);
  const original = Number(mrp);
  const percent = original > current ? Math.floor(((original - current) / original) * 100) : 0;
  const reduced = percent >= 1;
  const offerOff = !startsAt && offer ? Number(offer.discount) : 0;

  return (
    <div className={className}>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[length:var(--type-3xl)] leading-tight tracking-tight">
        {reduced && (
          <>
            <span aria-hidden="true" className="inline-flex items-center gap-0.5 font-bold text-green-700 dark:text-green-400">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-[0.75em] shrink-0">
                <path d="M12 4v16M5.5 13.5 12 20l6.5-6.5" />
              </svg>
              {percent}%
            </span>
            <span aria-hidden="true" className="font-normal text-neutral-500 line-through decoration-[1.5px] dark:text-neutral-400">
              {formatInrShort(original).replace("₹", "")}
            </span>
            <span className="sr-only">{`${percent}% off. Original price ${formatInrShort(original)}. Now`}</span>
          </>
        )}
        <span className="font-bold text-neutral-900 dark:text-neutral-50">
          {startsAt && <span className="me-1.5 text-[length:var(--type-base)] font-medium">From</span>}
          {formatInrShort(current)}
        </span>
      </p>
      {offerOff > 0 ? (
        <p className={BANNER}>
          <SealPercentIcon />
          <span>
            <strong className="font-semibold">{formatInrShort(offerOff)} off</strong> applied for you
          </span>
          <span className="ms-auto text-[length:var(--type-sm)] text-neutral-600 dark:text-neutral-400">
            {formatInrShort(Math.max(0, current - offerOff))} after offer
          </span>
        </p>
      ) : (
        reduced && (
          <p className={BANNER}>
            <SealPercentIcon />
            <span>
              <strong className="font-semibold">{formatInrShort(original - current)} off</strong> the original price
            </span>
          </p>
        )
      )}
    </div>
  );
}
