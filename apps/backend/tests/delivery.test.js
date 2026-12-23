const { usualDelivery, expectedDelivery } = require("../src/utils/delivery");

const order = (over) => ({ status: "CONFIRMED", placedAt: new Date("2026-12-23T10:00:00Z"), delivery: null, ...over });
const now = new Date("2026-12-24T10:00:00Z");

test("counts the usual days from the day of the order in India", () => {
  expect(usualDelivery(new Date("2026-12-23T10:00:00Z"))).toEqual({ from: "2026-12-27", to: "2026-12-30" });
  expect(usualDelivery(new Date("2026-12-23T19:00:00Z")).from).toBe("2026-12-28"); // already the 24th in India
});

test("uses the admin's dates when they were set", () => {
  const delivery = { expectedFrom: new Date("2027-01-02"), expectedTo: new Date("2027-01-04") };
  expect(expectedDelivery(order({ delivery }), now)).toEqual({ from: "2027-01-02", to: "2027-01-04", changed: true, late: false });
});

test("is late only after the last day, and says nothing once there is nothing to expect", () => {
  expect(expectedDelivery(order(), new Date("2026-12-30T18:00:00Z")).late).toBe(false);
  expect(expectedDelivery(order(), new Date("2026-12-30T19:00:00Z")).late).toBe(true);
  for (const status of ["PENDING", "DELIVERED", "CANCELLED", "RETURNED"]) expect(expectedDelivery(order({ status }), now)).toBeNull();
});
