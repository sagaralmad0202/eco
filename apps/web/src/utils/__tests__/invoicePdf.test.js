// The invoice a customer downloads, read back from the PDF itself.

import { afterEach, beforeEach, expect, it, vi } from "vitest";

const item = (n, changes) => ({
  productName: "Mustard Tunic", variantTitle: "Mustard / XS", sku: `T-${n}`, quantity: 1, unitPrice: "949.00", lineTotal: "949.00", ...changes,
});
const order = {
  orderNumber: "ORD-2027-0001", status: "CONFIRMED", paymentStatus: "PAID", currency: "INR",
  placedAt: "2027-01-01T20:00:00Z", // already 2 January in India
  subtotal: "949.00", discount: "0.00", shippingFee: "5.00", tax: "0.00", includedTax: "45.43", total: "954.00",
  shippingName: "Fatima Khan", shippingPhone: "9876543210", shippingLine1: "1 MG Road", shippingLine2: null,
  shippingCity: "Chennai", shippingState: "Tamil Nadu", shippingPostalCode: "600001", shippingCountry: "IN",
  user: { email: "fatima@example.test" },
  items: [item(1)],
  payments: [{ provider: "razorpay", providerPaymentId: "pay_1" }],
};
const RIGHT_COLUMN = 315;

beforeEach(() => {
  // Someone's own .env.local must not decide how these tests end.
  for (const name of ["NAME", "ADDRESS", "GSTIN", "PAN"]) vi.stubEnv(`VITE_SELLER_${name}`, "");
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

/** Downloads the invoice and returns the PDF as text. */
async function download(changes) {
  let file;
  URL.createObjectURL = (blob) => {
    file = blob;
    return "blob:invoice";
  };
  vi.resetModules(); // the seller's details are read once, when the shop is opened
  const { downloadInvoicePdf } = await import("../invoicePdf");
  downloadInvoicePdf({ ...order, ...changes });

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(file);
  });
}

/** What stands on each page, from top to bottom: { x, y, text }. */
const pagesOf = (pdf) =>
  pdf
    .split("endstream")
    .slice(0, -1)
    .map((page) => [...page.matchAll(/ ([\d.]+) ([\d.]+) Tm \((.*)\) Tj/g)].map(([, x, y, text]) => ({ x: Number(x), y: Number(y), text })));
const invoice = async (changes) => pagesOf(await download(changes));

const texts = (page) => page.map(({ text }) => text);
/** The lines under a heading in the right column, up to the next heading or the table. */
const under = (heading, page) => {
  const column = texts(page.filter(({ x }) => x === RIGHT_COLUMN));
  const lines = column.slice(column.indexOf(heading) + 1);
  return lines.includes("SHIP TO") ? lines.slice(0, lines.indexOf("SHIP TO")) : lines;
};

it("the invoice carries the shop's name, not the template's, and the date in India", async () => {
  const pdf = await download();
  expect(pdf).not.toMatch(/ciseco/i);
  const [page] = pagesOf(pdf);
  expect(texts(page)[0]).toBe("eco");
  expect(texts(page)).toContain("Invoice date 02 Jan 2027");
});

it("the invoice says who sells the goods, without the lines that are not set", async () => {
  expect(under("SOLD BY", (await invoice())[0])).toEqual(["eco"]);

  vi.stubEnv("VITE_SELLER_NAME", "Example Garments");
  vi.stubEnv("VITE_SELLER_ADDRESS", "1 Sample Road | Bengaluru 560001");
  vi.stubEnv("VITE_SELLER_GSTIN", "29ABCDE1234F1Z5");
  const seller = ["Example Garments", "1 Sample Road", "Bengaluru 560001", "GSTIN 29ABCDE1234F1Z5"];
  expect(under("SOLD BY", (await invoice())[0])).toEqual(seller);

  vi.stubEnv("VITE_SELLER_PAN", "ABCDE1234F");
  expect(under("SOLD BY", (await invoice())[0])).toEqual([...seller, "PAN ABCDE1234F"]);
});

it("a new order shows the GST inside its total, an older one the tax that was added", async () => {
  const fresh = texts((await invoice())[0]);
  expect(fresh.slice(fresh.indexOf("TOTAL"), -2)).toEqual(["TOTAL", "INR 954.00", "GST included in the total", "INR 45.43"]);
  expect(fresh).not.toContain("Tax");

  const older = texts((await invoice({ tax: "170.82", includedTax: "0.00", total: "1124.82" }))[0]);
  expect(older.slice(older.indexOf("Tax"), -2)).toEqual(["Tax", "INR 170.82", "TOTAL", "INR 1,124.82"]);
});

it("lists every GST inside the total with its rate, when the server can tell", async () => {
  const taxes = [
    { on: "Mustard Tunic", percent: 5, amount: "45.19" },
    { on: "Handwoven Chanderi Silk Cotton Kurta Set", percent: 18, amount: "426.97" },
    { on: "delivery", percent: null, amount: "0.40" }, // an order with both rates
  ];
  const page = texts((await invoice({ includedTax: "472.56", taxes }))[0]);
  expect(page.slice(page.indexOf("GST included in the total"), -2)).toEqual([
    "GST included in the total", "INR 472.56",
    "GST 5% on Mustard Tunic", "INR 45.19",
    "GST 18% on Handwoven Chanderi Silk", "Cotton Kurta Set", "INR 426.97",
    "GST on delivery", "INR 0.40",
  ]);

  expect(await invoice({ taxes: [] })).toEqual(await invoice());
});

it("a long list of taxes goes on over the page, not into the footer", async () => {
  const many = Array.from({ length: 35 }, (_, n) => item(n + 1, { productName: `Tunic ${n + 1}` }));
  const taxes = many.map(({ productName }) => ({ on: productName, percent: 5, amount: "45.19" }));
  const pages = await invoice({ items: many, taxes });
  const printed = pages.flatMap((page) => page.slice(0, -2)); // without the footer, a line at 49
  expect(texts(printed).filter((text) => text.startsWith("GST 5%"))).toEqual(taxes.map(({ on }) => `GST 5% on ${on}`));
  expect(Math.min(...printed.map(({ y }) => y))).toBeGreaterThan(49);
  expect(texts(pages.at(-1))).not.toContain("ITEM DESCRIPTION"); // no heading over an empty table
});

it("a long name and address are printed in full and stay in their column", async () => {
  const shippingName = "Venkata Subrahmanyam Lakshminarayana Raghavendra Krishnamurthy";
  const shippingLine1 = "FLAT NO 1203, 12TH FLOOR, TOWER B, SAMPLE LAKESIDE HABITAT APARTMENTS, WHITEFIELD MAIN ROAD, NEAR THE OLD WATER TANK";
  const [page] = await invoice({ shippingName, shippingLine1 });
  const lines = under("SHIP TO", page);
  expect(lines.join(" ")).toBe(`${shippingName} ${shippingLine1} Chennai, Tamil Nadu, 600001 India`);
  // 232 points are free there, and a capital letter takes about 6.
  expect(Math.max(...lines.map((line) => line.length))).toBeLessThan(50);
});

it("an order over several pages keeps every item, and its totals stand under the last one", async () => {
  const many = Array.from({ length: 35 }, (_, n) => item(n + 1));
  const pages = await invoice({ items: many });
  expect(pages).toHaveLength(3);
  expect(pages.flatMap(texts).filter((text) => text.includes("SKU"))).toHaveLength(35);
  expect(pages.map((page) => texts(page).includes("TOTAL"))).toEqual([false, false, true]);
  expect(texts(pages[2]).at(-1)).toBe("Page 3 of 3");

  // These end so low on the page that the totals once got a page of their own.
  const twoLines = (n) => item(n, { productName: "Handwoven Chanderi Silk Cotton Kurta Set", variantTitle: "Emerald Green / 3XL" });
  const threeLines = item(7, { productName: "Handwoven Chanderi Silk Cotton Festive Anarkali Kurta Set with Dupatta and Embroidered Yoke", variantTitle: "Emerald Green with Antique Gold / 3XL" });
  expect(await invoice({ items: [1, 2, 3, 4, 5, 6].map(twoLines).concat(threeLines) })).toHaveLength(1);
});
