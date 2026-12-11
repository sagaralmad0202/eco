const { Prisma } = require("@prisma/client");
const { parseSheet, planOriginalPrices, percentOff, writeChanges } = require("../scripts/setOriginalPrices");

const D = (value) => new Prisma.Decimal(value);
const variant = (sku, price, compareAtPrice = null, productSlug = "tee") => ({
  id: `id-${sku}`,
  sku,
  price: D(price),
  compareAtPrice: compareAtPrice == null ? null : D(compareAtPrice),
  productSlug,
});

describe("parseSheet", () => {
  test("reads a CSV saved from a spreadsheet: byte-order mark, notes, quoted amounts, ₹ signs", () => {
    const text = '﻿product,originalPrice\r\n# demo prices\r\ntee,"1,299"\r\npolo,₹999\r\nskirt,\r\n';
    expect(parseSheet(text, "mrp.csv")).toEqual([
      { line: 3, sku: null, product: "tee", originalPrice: "1299.00" },
      { line: 4, sku: null, product: "polo", originalPrice: "999.00" },
      { line: 5, sku: null, product: "skirt", originalPrice: null },
    ]);
  });

  test("accepts sku and mrp columns, and JSON sheets", () => {
    expect(parseSheet("sku,mrp\nTEE-S,1299.5\n", "mrp.csv")).toEqual([
      { line: 2, sku: "TEE-S", product: null, originalPrice: "1299.50" },
    ]);
    expect(parseSheet('[{ "sku": "TEE-S", "mrp": 1299 }]', "mrp.json")).toEqual([
      { line: 1, sku: "TEE-S", product: null, originalPrice: "1299.00" },
    ]);
  });

  test("stops at an amount it can't read, or a row with no sku or product, naming the line", () => {
    expect(() => parseSheet("sku,mrp\nTEE-S,12.345\n", "mrp.csv")).toThrow('Line 2: "12.345" is not an amount.');
    expect(() => parseSheet("sku,mrp\n,999\n", "mrp.csv")).toThrow("Line 2: give a sku or a product slug.");
  });
});

describe("planOriginalPrices", () => {
  const variants = [
    variant("TEE-S", "499.00"),
    variant("TEE-M", "499.00"),
    variant("TEE-L", "549.00", "999.00"),
    variant("POLO-S", "749.00", null, "polo"),
  ];

  test("a product row prices every size; a SKU row overrides it wherever it sits in the sheet", () => {
    const rows = [
      { line: 2, sku: "TEE-L", product: null, originalPrice: "1099.00" },
      { line: 3, sku: null, product: "tee", originalPrice: "1299.00" },
    ];
    const { changes, rejected, unmatched } = planOriginalPrices(rows, variants);
    expect(changes).toEqual([
      { id: "id-TEE-L", sku: "TEE-L", price: "549.00", before: "999.00", after: "1099.00" },
      { id: "id-TEE-M", sku: "TEE-M", price: "499.00", before: null, after: "1299.00" },
      { id: "id-TEE-S", sku: "TEE-S", price: "499.00", before: null, after: "1299.00" },
    ]);
    expect(rejected).toEqual([]);
    expect(unmatched).toEqual([]);
  });

  test("refuses an original price that isn't above the selling price", () => {
    const { changes, rejected } = planOriginalPrices([{ line: 2, sku: null, product: "polo", originalPrice: "749.00" }], variants);
    expect(changes).toEqual([]);
    expect(rejected).toEqual([
      { sku: "POLO-S", line: 2, reason: "original price ₹749.00 is not above the selling price ₹749.00" },
    ]);
  });

  test("leaves values already in place, removes one on request, and reports rows it can't match", () => {
    const rows = [
      { line: 2, sku: "TEE-S", product: null, originalPrice: null },
      { line: 3, sku: "TEE-L", product: null, originalPrice: null },
      { line: 4, sku: "NOPE", product: null, originalPrice: "100.00" },
      { line: 5, sku: null, product: "ghost", originalPrice: "100.00" },
    ];
    const { changes, unmatched } = planOriginalPrices(rows, variants);
    expect(changes).toEqual([{ id: "id-TEE-L", sku: "TEE-L", price: "549.00", before: "999.00", after: null }]);
    expect(unmatched.map((r) => r.line)).toEqual([4, 5]);
  });
});

test("percentOff is the saving the storefront shows: rounded down, none under 1%", () => {
  expect(percentOff("649.00", "1299.00")).toBe(50);
  expect(percentOff("71.00", "100.00")).toBe(29);
  expect(percentOff("999.00", "1000.00")).toBeNull();
});

describe("writeChanges", () => {
  const changes = [
    { id: "a", sku: "A", price: "499.00", before: null, after: "1299.00" },
    { id: "b", sku: "B", price: "499.00", before: null, after: "1299.00" },
    { id: "c", sku: "C", price: "549.00", before: "999.00", after: null },
  ];
  const fakePrisma = (calls, count = (args) => args.where.id.in.length) => ({
    productVariant: {
      updateMany: (args) => {
        calls.push(args);
        return { count: count(args) };
      },
    },
    $transaction: (operations) => Promise.all(operations),
  });

  test("one guarded statement per pair of values, in one transaction", async () => {
    const calls = [];
    await expect(writeChanges(fakePrisma(calls), changes, { from: "before", to: "after" })).resolves.toBe(3);
    expect(calls).toHaveLength(2);
    expect(calls[0].where.id.in).toEqual(["a", "b"]);
    expect(calls[0].where.compareAtPrice).toBeNull();
    expect(calls[0].data.compareAtPrice.toFixed(2)).toBe("1299.00");
    expect(calls[1].where).toEqual({ id: { in: ["c"] }, compareAtPrice: D("999.00") });
    expect(calls[1].data.compareAtPrice).toBeNull();
  });

  test("a revert only touches variants still holding the value it set", async () => {
    const calls = [];
    // Someone edited "b" since: its guard no longer matches.
    const written = await writeChanges(fakePrisma(calls, (args) => args.where.id.in.filter((id) => id !== "b").length), changes, {
      from: "after",
      to: "before",
    });
    expect(written).toBe(2);
    expect(calls[0].where.compareAtPrice.toFixed(2)).toBe("1299.00");
    expect(calls[0].data.compareAtPrice).toBeNull();
  });
});
