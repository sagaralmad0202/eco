import { expect, it } from "vitest";
import { deliveryMessage, formatDeliveryDates } from "../delivery";

it("writes the dates once per month", () => {
  expect(formatDeliveryDates({ from: "2026-12-27", to: "2026-12-30" })).toBe("27–30 December");
  expect(formatDeliveryDates({ from: "2026-12-30", to: "2027-01-02" })).toBe("30 December – 2 January");
  expect(formatDeliveryDates({ from: "2026-12-30", to: "2026-12-30" })).toBe("30 December");
});

it("never promises dates that have passed", () => {
  expect(deliveryMessage({ from: "2026-12-01", to: "2026-12-04", late: true })).toMatch(/longer than expected/);
  expect(deliveryMessage(null)).toBeNull();
});
