const day = (date, options) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...options });

/** { from: "2026-12-27", to: "2026-12-30" } → "27–30 December"; "30 December – 2 January" across months. */
export function formatDeliveryDates({ from, to }) {
  const last = day(to, { day: "numeric", month: "long" });
  if (from === to) return last;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${day(from, { day: "numeric" })}–${last}`;
  return `${day(from, { day: "numeric", month: "long" })} – ${last}`;
}

/** What to tell the customer about an order's `delivery`, or null when there is nothing to expect. */
export function deliveryMessage(delivery) {
  if (!delivery) return null;
  return delivery.late
    ? "This delivery is taking longer than expected"
    : `Expected delivery: ${formatDeliveryDates(delivery)}`;
}

export const DELIVERY_NOTE = "These dates are an estimate and can change.";
