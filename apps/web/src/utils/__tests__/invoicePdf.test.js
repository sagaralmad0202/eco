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

// jsdom cannot draw. This canvas keeps what it is asked to write; each character is 0.6 of the font size wide.
let drawn;
const canvasContext = {
  measureText(text) {
    const size = parseFloat(this.font.match(/[\d.]+(?=px)/)[0]);
    const width = text.length * size * 0.6;
    return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: size, actualBoundingBoxDescent: size * 0.3 };
  },
  fillText: (text) => drawn.push(text),
  getImageData: (x, y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
};

beforeEach(() => {
  drawn = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext);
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

it("a name and address in Hindi are drawn by the browser where the English ones would stand", async () => {
  const english = { shippingName: "Asha Verma", shippingLine1: "12 Rose Garden Road" };
  const hindi = { shippingName: "आशा वर्मा", shippingLine1: "१२ रोज़ गार्डन रोड" };
  const isEnglish = ({ text }) => Object.values(english).includes(text);

  const [page] = await invoice(english);
  expect(drawn).toEqual([]);
  const pdf = await download(hindi);
  expect(drawn).toEqual([hindi.shippingName, hindi.shippingName, hindi.shippingLine1]);
  expect(pagesOf(pdf)[0]).toEqual(page.filter((line) => !isEnglish(line))); // nothing else moves

  const pictures = [...pdf.matchAll(/ ([\d.]+) ([\d.]+) cm \/P\d Do/g)].map(([, x, bottom]) => ({ x: Number(x), bottom: Number(bottom) }));
  page.filter(isEnglish).forEach(({ x, y }, index) => {
    expect(Math.abs(pictures[index].x - x)).toBeLessThan(0.5);
    expect(y - pictures[index].bottom).toBeGreaterThan(0); // room for what hangs below the line
    expect(y - pictures[index].bottom).toBeLessThan(4);
  });
});

it("a long address in Hindi stays in its column, and no letter loses its vowel sign", async () => {
  const shippingLine1 = "फ्लैट नंबर १२०३, बारहवीं मंज़िल, टावर बी, सैंपल लेकसाइड अपार्टमेंट्स, व्हाइटफ़ील्ड मेन रोड, पुरानी टंकी के पास";
  const shippingLine2 = "कि".repeat(60); // one word, wider than the column
  await download({ shippingLine1, shippingLine2 });
  expect(drawn.join(" ")).toContain(shippingLine1);
  expect(drawn.join("")).toContain(shippingLine2);
  expect(drawn.filter((line) => /^\p{M}/u.test(line))).toEqual([]);
  // 232 points are free there, and the canvas of this test takes 5.1 for a character.
  expect(Math.max(...drawn.map((line) => line.length))).toBeLessThanOrEqual(45);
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
