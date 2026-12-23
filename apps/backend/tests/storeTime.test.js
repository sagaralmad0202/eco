const { startOfStoreDay, storeDate, addDays } = require("../src/utils/storeTime");

test("days start at midnight in India", () => {
  expect(startOfStoreDay("2026-12-01").toISOString()).toBe("2026-11-30T18:30:00.000Z");
  expect(storeDate(new Date("2026-11-30T18:30:00Z"))).toBe("2026-12-01");
  expect(storeDate(new Date("2026-11-30T18:29:59Z"))).toBe("2026-11-30");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
});
