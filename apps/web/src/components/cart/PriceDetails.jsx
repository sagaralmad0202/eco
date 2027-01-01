import { ChevronDownIcon, InformationCircleIcon } from "@heroicons/react/24/outline";
import { formatInr } from "../../utils/currency";
import { TAX_NOTE } from "../../utils/storePolicy";

const BOX =
  "rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-5 dark:border-neutral-700 dark:bg-neutral-800/40";

const Row = ({ label, amount }) => (
  <div className="flex justify-between gap-4 py-2">
    <span>{label}</span>
    <span className="font-semibold">{amount}</span>
  </div>
);

/** A row that opens to what its amount is made of. */
const Group = ({ label, amount, amountClass = "", Icon = ChevronDownIcon, isOpen = true, children, ...rest }) => (
  <details open={isOpen} className="group transition-opacity aria-busy:opacity-60" {...rest}>
    <summary className="flex cursor-pointer list-none justify-between gap-4 py-2 [&::-webkit-details-marker]:hidden">
      <span className="flex items-center gap-1.5">
        {label}
        <Icon
          aria-hidden="true"
          className={`size-4 shrink-0 text-fg-tertiary ${Icon === ChevronDownIcon ? "transition-transform group-open:rotate-180" : ""}`}
        />
      </span>
      <span className={`font-semibold ${amountClass}`}>{amount}</span>
    </summary>
    <div className="space-y-1.5 pb-2 text-neutral-500 dark:text-neutral-400">{children}</div>
  </details>
);

const Line = ({ label, amount }) => (
  <div className="flex justify-between gap-6">
    <span>{label}</span>
    <span className="shrink-0">{amount}</span>
  </div>
);

const taxLabel = ({ on, percent }) => `GST${percent ? ` ${percent}%` : ""}${on ? ` on ${on}` : ""}`;

/**
 * What an order costs, from the listing price to the total, with every fee,
 * discount and tax: the same rows at checkout, in the bag and on the page of an
 * order. `amounts` are the server's.
 *
 * GST is inside the prices, so it stands under the total and is not added to it.
 * Only an order or a server from before January 2027 adds tax (`amounts.tax`).
 */
export default function PriceDetails({ amounts, onShowShipping, className = BOX }) {
  const price = Number(amounts.subtotal);
  const listingPrice = Number(amounts.listingPrice ?? 0); // an order does not keep it
  const deliveryFee = Number(amounts.shippingFee);
  const addedTax = Number(amounts.tax ?? 0);
  const discount = Number(amounts.discount ?? 0);
  const isReduced = listingPrice > price;
  const taxes = amounts.taxes?.length ? amounts.taxes : [{ amount: amounts.includedTax }];

  return (
    <div className={`text-left text-sm text-neutral-900 dark:text-neutral-100 ${className}`}>
      {isReduced ? (
        <>
          <Row label="Listing price" amount={formatInr(listingPrice)} />
          <Group label="Special price" amount={formatInr(price)} Icon={InformationCircleIcon} isOpen={false}>
            You save {formatInr(listingPrice - price)} on the listing price.
          </Group>
        </>
      ) : (
        <Row label="Price" amount={formatInr(price)} />
      )}

      <Group label={addedTax > 0 ? "Total fees and taxes" : "Total fees"} amount={formatInr(deliveryFee + addedTax)}>
        <Line
          label={
            onShowShipping ? (
              <button
                type="button"
                onClick={onShowShipping}
                className="cursor-pointer underline decoration-dotted underline-offset-4 hover:text-neutral-900 dark:hover:text-neutral-200"
              >
                Delivery fee
              </button>
            ) : (
              "Delivery fee"
            )
          }
          amount={deliveryFee > 0 ? formatInr(deliveryFee) : "Free"}
        />
        {addedTax > 0 ? <Line label="Tax" amount={formatInr(addedTax)} /> : null}
      </Group>

      {discount > 0 ? (
        <Group
          label={isReduced ? "Other discount" : "Discount"}
          amount={`−${formatInr(discount)}`}
          amountClass="text-green-700 dark:text-green-400"
        >
          <Line
            label={`Offer applied${amounts.couponCode ? ` (${amounts.couponCode})` : ""}`}
            amount={`−${formatInr(discount)}`}
          />
        </Group>
      ) : null}

      <div className="mt-2 flex justify-between gap-4 border-t border-dashed border-neutral-300 pt-3 pb-1 text-base font-semibold dark:border-neutral-600">
        <span>Total amount</span>
        <span>{formatInr(amounts.total)}</span>
      </div>

      {Number(amounts.includedTax) > 0 ? (
        <Group label={TAX_NOTE} amount={formatInr(amounts.includedTax)} aria-busy={Boolean(amounts.isEstimate)}>
          {taxes.map((tax) => (
            <Line key={taxLabel(tax)} label={taxLabel(tax)} amount={formatInr(tax.amount)} />
          ))}
        </Group>
      ) : null}
    </div>
  );
}
