const mockPrisma = {
  product: { findMany: jest.fn() },
  category: { findMany: jest.fn() },
  review: { groupBy: jest.fn() },
};
jest.mock("../src/lib/prisma", () => mockPrisma);

const { delPattern } = require("../src/lib/cache");
const { getRedisClient } = require("../src/lib/redis");
const products = require("../src/services/product.service");

// Lists, filters, the menu and the search box share one copy of the catalogue.

const style = (name) => ({
  id: name,
  name,
  slug: name,
  brand: "Eco",
  isActive: true,
  isFeatured: false,
  categoryId: "shirts",
  category: { id: "shirts", name: "Shirts", slug: "shirts" },
  listings: [],
  patterns: [],
  occasions: [],
  attributes: {},
  publishedAt: new Date("2026-11-01"),
  createdAt: new Date("2026-11-01"),
  images: [],
  variants: [{ id: `${name}-m`, sku: name, price: "999.00", compareAtPrice: null, stock: 5, size: "M", sizeSystem: "ALPHA" }],
});
const row = { id: "shirts", slug: "shirts", name: "Shirts", parentId: null, isActive: true, retiredAt: null };

let shop = [];
const timesRead = () => mockPrisma.category.findMany.mock.calls.length;
const later = (ms) => {
  const now = Date.now();
  jest.spyOn(Date, "now").mockReturnValue(now + ms);
};
// Every list has a page size of its own, so a stored answer is never used.
let limit = 0;
const names = async () => (await products.listProducts({ page: 1, limit: (limit += 1) + 10 })).items.map((p) => p.name);

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  shop = [style("Linen shirt")];
  mockPrisma.review.groupBy.mockResolvedValue([]);
  mockPrisma.category.findMany.mockImplementation(async () => [row]);
  mockPrisma.product.findMany.mockImplementation(async ({ where, include }) =>
    include ? shop.filter((p) => where.id.in.includes(p.id)) : shop.map((p) => ({ ...p })),
  );
  await products.clearCatalogueCaches();
});

test("is read once for the list, the filters, the menu and the search box together", async () => {
  await Promise.all([
    names(),
    products.listFacets({ page: 1, limit: 12 }),
    products.listCategories(),
    products.suggestProducts({ q: "linen", limit: 5 }),
  ]);
  await names();
  expect(timesRead()).toBe(1);
});

test("is read again after a minute: a list waits for it, the search box does not", async () => {
  await names();
  shop.push(style("Cotton shirt"));
  expect(await names()).toEqual(["Linen shirt"]);

  later(61_000);
  let answer;
  mockPrisma.category.findMany.mockImplementationOnce(() => new Promise((resolve) => (answer = () => resolve([row]))));
  const typed = await products.suggestProducts({ q: "shirt", limit: 5 });
  expect(typed.products.map((p) => p.name)).toEqual(["Linen shirt"]);

  const list = names();
  answer();
  expect(await list).toEqual(expect.arrayContaining(["Linen shirt", "Cotton shirt"]));
  expect(timesRead()).toBe(2);
});

test("is read again at once after a change, here or on another server", async () => {
  await names();
  shop = [style("Wool shirt")];
  await delPattern("cache:products:*");
  expect(await names()).toEqual(["Wool shirt"]);

  shop = [style("Silk shirt")];
  await getRedisClient().set("cache:version:products", "set-by-another-server");
  expect(await names()).toEqual(["Silk shirt"]);
});

test("does not keep what was read before a change", async () => {
  let answer;
  mockPrisma.category.findMany.mockImplementationOnce(() => new Promise((resolve) => (answer = () => resolve([row]))));
  const before = names();
  while (!answer) await new Promise(setImmediate);
  await delPattern("cache:products:*");
  answer();
  await before;

  shop = [style("Wool shirt")];
  expect(await names()).toEqual(["Wool shirt"]);
});

test("a failed read reaches the visitor who waited, and the next one tries again", async () => {
  mockPrisma.category.findMany.mockRejectedValueOnce(new Error("no connection"));
  await expect(names()).rejects.toThrow("no connection");
  expect(await names()).toEqual(["Linen shirt"]);

  later(61_000);
  mockPrisma.category.findMany.mockRejectedValueOnce(new Error("no connection"));
  const typed = await products.suggestProducts({ q: "shirt", limit: 5 });
  expect(typed.products).toHaveLength(1);
});
