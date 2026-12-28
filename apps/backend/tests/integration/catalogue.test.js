const { as, prisma, joinedReads, statementsOf, emptyDatabase, closeConnections } = require("./helpers/app");
const { createUser, createCategory, createProduct } = require("./helpers/data");
const { clearCacheForTesting } = require("../../src/lib/cache");
const { clearCatalogueCaches } = require("../../src/services/product.service");

const shop = as();
const names = ({ body }) => body.items.map((product) => product.name);

let shirts;
let admin;
beforeEach(async () => {
  await emptyDatabase();
  await clearCacheForTesting();
  await clearCatalogueCaches();
  admin = await createUser({ role: "ADMIN" });
  shirts = await createCategory({ name: "Shirts", slug: "shirts" });
});
afterAll(closeConnections);

const createProducts = async (count) => {
  const products = [];
  for (let i = 0; i < count; i += 1) {
    products.push(await createProduct({ name: `Shirt ${i}`, categoryId: shirts.id, sizes: [{ size: "S" }, { size: "M" }] }));
  }
  return products;
};

describe("pages", () => {
  test("have the size that was asked for, never repeat a product and count all of them", async () => {
    await createProducts(7);
    const pages = [];
    for (const page of [1, 2, 3, 4]) pages.push(await shop.get(`/products?page=${page}&limit=3`));

    expect(pages.map((page) => page.body.items.length)).toEqual([3, 3, 1, 0]);
    expect(new Set(pages.flatMap(names)).size).toBe(7);
    expect(pages[0].body.pagination).toEqual({ page: 1, limit: 3, total: 7, totalPages: 3, hasNext: true, hasPrev: false });
    expect(pages[2].body.pagination).toMatchObject({ hasNext: false, hasPrev: true });
  });

  test.each(["page=0", "page=-1", "page=abc", "limit=0", "limit=51", "limit=999999", "page=1.5"])(
    "refuses ?%s",
    async (query) => {
      expect((await shop.get(`/products?${query}`)).status).toBe(422);
    },
  );
});

test("a page of many products asks the database as often as a page of one", async () => {
  await createProducts(12);
  const page = async (query) => (await statementsOf(() => shop.get(`/products?${query}`).expect(200))).count;
  await page("limit=2"); // reads the catalogue

  expect(await page("page=1&limit=12")).toBe(await page("page=1&limit=1"));
  expect(await page("page=1&limit=12")).toBe(0); // this page is stored now
});

test("a product page is read once, then stored", async () => {
  const [product] = await createProducts(1);
  const visit = () => statementsOf(() => shop.get(`/products/${product.slug}`).expect(200));
  const [first, second] = [await visit(), await visit()];
  expect(first.count).toBeGreaterThan(0);
  expect(second.count).toBe(0);
  expect(second.result.body).toEqual(first.result.body);
});

describe("what an admin changes shows in the shop at once", () => {
  const editForm = async (id) => {
    const { data } = (await as(admin).get(`/admin/products/${id}`)).body;
    return {
      ...Object.fromEntries(
        ["name", "description", "brand", "fabric", "fibreComposition", "careInstructions", "isActive", "isFeatured"].map(
          (field) => [field, data[field] ?? null],
        ),
      ),
      categoryId: shirts.id,
      variants: data.variants.map(({ id: variantId, sku, price, stock, size, colorName, colorFamily, sizeSystem }) => ({
        id: variantId, sku, price, stock, previousStock: stock, size, colorName, colorFamily, sizeSystem,
      })),
      images: data.images.map((image) => ({ id: image.id, colorName: image.colorName })),
    };
  };

  test("a price and a name", async () => {
    const [product] = await createProducts(1);
    expect((await shop.get(`/products/${product.slug}`)).body.data.priceFrom).toBe("100.00");
    expect(names(await shop.get("/products"))).toEqual(["Shirt 0"]);

    const form = await editForm(product.id);
    form.name = "Linen shirt";
    form.variants.forEach((variant) => (variant.price = "80.00"));
    const saved = await as(admin).put(`/admin/products/${product.id}`).send(form);
    expect(saved.status).toBe(200);

    expect((await shop.get(`/products/${product.slug}`)).body.data).toMatchObject({ name: "Linen shirt", priceFrom: "80.00" });
    const list = await shop.get("/products");
    expect(list.body.items[0]).toMatchObject({ name: "Linen shirt", priceFrom: "80.00" });
    expect((await shop.get("/products/suggestions?q=linen")).body.data.products).toHaveLength(1);
  });

  test("the last piece that is gone, a hidden product and a deleted one", async () => {
    const [product, other] = await createProducts(2);
    const [small] = product.variants;
    await shop.get("/products?inStock=true");
    await shop.get(`/products/${product.slug}`);

    await as(admin).patch(`/admin/stock/${small.id}`).send({ stock: 0, previousStock: small.stock }).expect(200);
    const page = await shop.get(`/products/${product.slug}`);
    expect(page.body.data.variants.find((variant) => variant.id === small.id)).toMatchObject({ stock: 0, inStock: false });
    // Two admins at once: the second one saw an old number.
    await as(admin).patch(`/admin/stock/${small.id}`).send({ stock: 5, previousStock: small.stock }).expect(409);

    await as(admin).patch(`/admin/products/${product.id}/active`).send({ isActive: false }).expect(200);
    expect(names(await shop.get("/products"))).toEqual(["Shirt 1"]);
    await shop.get(`/products/${product.slug}`).expect(404);

    await as(admin).delete(`/admin/products/${other.id}`).expect(200);
    expect(names(await shop.get("/products"))).toEqual([]);
  });
});

test("words that look like SQL are only words", async () => {
  await createProducts(2);
  const before = await prisma.product.count();
  const words = ["'; DROP TABLE products; --", "' OR '1'='1", "%' UNION SELECT * FROM users --", "\\'; --", "$1"];
  for (const word of words) {
    const text = encodeURIComponent(word);
    const answers = [
      await shop.get(`/products?search=${text}`),
      await shop.get(`/products?category=${text}`),
      await shop.get(`/products/suggestions?q=${text}`),
      await shop.get(`/products/${text}`),
      await as(admin).get(`/admin/orders?q=${text}`),
      await as(admin).get(`/admin/customers?q=${text}`),
      await as(admin).get(`/admin/products?q=${text}`),
      await as(admin).get(`/admin/payments?q=${text}`),
      await as(admin).get(`/admin/dashboard?from=2026-01-01&to=2026-12-31&category=${text}&state=${text}&method=${text}`),
    ];
    expect(answers.map(({ status }) => status).filter((status) => ![200, 404].includes(status))).toEqual([]);
    expect(JSON.stringify(answers.map(({ body }) => body))).not.toMatch(/passwordHash|syntax error/);
  }
  expect(await prisma.product.count()).toBe(before);
});

test("the client that joins tables returns the same as the one that does not", async () => {
  await createProducts(3);
  const query = {
    orderBy: { name: "asc" },
    include: { category: true, variants: { orderBy: { sku: "asc" } }, images: true, listings: true },
  };
  const [plain, joined] = [await prisma.product.findMany(query), await joinedReads.product.findMany(query)];
  expect(JSON.parse(JSON.stringify(joined))).toEqual(JSON.parse(JSON.stringify(plain)));
  expect(joined[0].variants[0].price.constructor.name).toBe(plain[0].variants[0].price.constructor.name);
});
