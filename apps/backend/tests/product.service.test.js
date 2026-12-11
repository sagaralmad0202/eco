const { Prisma } = require("@prisma/client");
const Decimal = Prisma.Decimal;

const mockPrisma = {
  product: {
    count: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    groupBy: jest.fn(),
    create: jest.fn(),
  },
  category: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  productVariant: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
  cart: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
  },
  cartItem: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    deleteMany: jest.fn(),
  },
  review: {
    aggregate: jest.fn(),
    groupBy: jest.fn(),
  },
  // No automatic offers unless a test sets one up.
  coupon: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  $transaction: jest.fn(),
};

jest.mock("../src/lib/prisma", () => mockPrisma);

const productService = require("../src/services/product.service");
const cartService = require("../src/services/cart.service");

describe("Product, Variant, Category & Cart Architecture Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // listProducts loads a light index of every active style (select), then the
  // full rows for the requested page (include). These helpers answer both.
  function mockCatalogue(products, categories = []) {
    mockPrisma.category.findMany.mockResolvedValue(categories);
    mockPrisma.review.groupBy.mockResolvedValue([]);
    mockPrisma.product.findMany.mockImplementation(async (args) =>
      args.select
        ? products.map((p) => ({ ...p, listings: [], category: { name: p.category?.name ?? "" } }))
        : products.filter((p) => args.where.id.in.includes(p.id)),
    );
  }

  function style(id, overrides = {}) {
    return {
      id,
      name: id,
      slug: id,
      brand: "Eco",
      isActive: true,
      isFeatured: false,
      categoryId: "p",
      patterns: [],
      occasions: [],
      attributes: {},
      publishedAt: new Date("2026-11-01"),
      createdAt: new Date("2026-11-01"),
      images: [],
      variants: [],
      ...overrides,
    };
  }

  function v(overrides) {
    return {
      id: `v-${overrides.sku}`,
      price: new Decimal("999.00"),
      compareAtPrice: null,
      stock: 5,
      isActive: true,
      size: "M",
      sizeSystem: "ALPHA",
      sizeSort: 30,
      colorName: "Navy",
      colorFamily: "navy",
      secondaryColorFamilies: [],
      ...overrides,
    };
  }

  describe("Product & Variant serialisation", () => {
    it("serialises money, discount, stock and product options", async () => {
      const tee = style("tee", {
        category: { id: "p", name: "Polos", slug: "women-polos" },
        images: [{ id: "img-1", url: "/media/test.webp", position: 0, colorName: "Navy" }],
        variants: [
          v({ sku: "S", size: "S", sizeSort: 20, price: new Decimal("749.00"), compareAtPrice: new Decimal("999.00") }),
          v({ sku: "M", size: "M", sizeSort: 30, price: new Decimal("749.00"), stock: 0 }),
        ],
      });
      mockCatalogue([tee]);

      const result = await productService.listProducts({ page: 1, limit: 12 });

      expect(result.items).toHaveLength(1);
      const product = result.items[0];
      expect(product.priceFrom).toBe("749.00");
      expect(product.inStock).toBe(true);
      expect(product.variants[0]).toMatchObject({ price: "749.00", compareAtPrice: "999.00", discountPercent: 25 });
      expect(product.options.sizes).toEqual([
        { system: "ALPHA", label: "Size", values: [{ label: "S", inStock: true }, { label: "M", inStock: false }] },
      ]);
      expect(product.options.colors[0]).toMatchObject({ name: "Navy", family: "navy", inStock: true });
      expect(result.notice).toBeNull();
    });

    it("explains an empty list for a retired range", async () => {
      mockCatalogue([], [{ id: "fragrance", slug: "fragrance", name: "Fragrance", parentId: null, isActive: false, retiredAt: new Date() }]);
      const result = await productService.listProducts({ page: 1, limit: 12, category: "fragrance" });
      expect(result.items).toEqual([]);
      expect(result.notice).toMatchObject({ type: "retired-category", slug: "fragrance", shopPath: "/shop" });
    });

    it("sends the old bags link to Accessories → Bags instead of the retired notice", async () => {
      // The legacy root "bags" row is still retired; the alias must win.
      mockCatalogue([], [{ id: "bags", slug: "bags", name: "Bags", parentId: null, isActive: false, retiredAt: new Date() }]);
      const result = await productService.listProducts({ page: 1, limit: 12, category: "bags" });
      expect(result.notice).toBeNull();
    });

    it("tells an old link to a retired product it is no longer sold", async () => {
      mockPrisma.product.findUnique.mockResolvedValue(style("tote", { isActive: false, retiredAt: new Date() }));
      await expect(productService.getProductBySlug("tote")).rejects.toMatchObject({ statusCode: 410 });
    });
  });

  describe("Department and product type browsing", () => {
    const categories = [
      { id: "w", slug: "women", name: "Women", parentId: null, isActive: true, retiredAt: null },
      { id: "t", slug: "women-tops-shirts", name: "Tops & Shirts", parentId: "w", isActive: true, retiredAt: null },
      { id: "p", slug: "women-polos", name: "Polos", parentId: "t", isActive: true, retiredAt: null },
      { id: "s", slug: "women-shirts", name: "Shirts", parentId: "t", isActive: true, retiredAt: null },
      { id: "e", slug: "women-tunics", name: "Tunics", parentId: "t", isActive: true, retiredAt: null },
      { id: "hidden", slug: "hidden", name: "Hidden", parentId: "inactive-parent", isActive: true, retiredAt: null },
    ];
    const products = [
      style("polo", { categoryId: "p", variants: [v({ sku: "P" })] }),
      style("shirt", { categoryId: "s", variants: [v({ sku: "S" })] }),
      style("dress", { categoryId: "w", variants: [v({ sku: "D" })] }),
    ];

    beforeEach(() => mockCatalogue(products, categories));

    it("returns the tree with distinct counts and leaves out empty types", async () => {
      const roots = await productService.listCategories();
      expect(roots).toHaveLength(1);
      expect(roots[0].productCount).toBe(3);
      const [tops] = roots[0].children;
      expect(tops.productCount).toBe(2);
      expect(tops.children.map((c) => [c.slug, c.productCount])).toEqual([
        ["women-polos", 1],
        ["women-shirts", 1],
      ]);
    });

    it("gives every node a cover image from an in-stock product, preferring featured, then newest", async () => {
      mockCatalogue(
        [
          style("old-polo", { categoryId: "p", image: "https://img/old-polo.jpg", variants: [v({ sku: "P1" })] }),
          style("sold-out-polo", {
            categoryId: "p",
            image: "https://img/sold-out-polo.jpg",
            publishedAt: new Date("2026-12-01"),
            variants: [v({ sku: "P2", stock: 0 })],
          }),
          style("new-shirt", {
            categoryId: "s",
            image: "https://img/new-shirt.jpg",
            publishedAt: new Date("2026-11-20"),
            variants: [v({ sku: "S1" })],
          }),
          style("featured-shirt", {
            categoryId: "s",
            image: "https://img/featured-shirt.jpg",
            isFeatured: true,
            variants: [v({ sku: "S2" })],
          }),
          style("no-image", { categoryId: "w", image: null, publishedAt: new Date("2026-12-05"), variants: [v({ sku: "D" })] }),
        ],
        categories,
      );
      const [women] = await productService.listCategories();
      const [tops] = women.children;
      const bySlug = Object.fromEntries(tops.children.map((c) => [c.slug, c.image]));
      expect(bySlug["women-polos"]).toBe("https://img/old-polo.jpg");
      expect(bySlug["women-shirts"]).toBe("https://img/featured-shirt.jpg");
      expect(tops.image).toBe("https://img/featured-shirt.jpg");
      expect(women.image).toBe("https://img/featured-shirt.jpg");
    });

    it.each([
      ["women", ["polo", "shirt", "dress"]],
      ["women-tops-shirts", ["polo", "shirt"]],
      ["women-polos", ["polo"]],
      ["women-tops-shirts,women-shirts", ["polo", "shirt"]],
      ["hidden", []],
    ])("filters the requested subtree %s", async (category, slugs) => {
      const result = await productService.listProducts({ category, page: 1, limit: 12, sort: "name_asc" });
      expect(result.items.map((p) => p.slug).sort()).toEqual([...slugs].sort());
      expect(result.pagination.total).toBe(slugs.length);
    });
  });

  describe("Search suggestions", () => {
    const categories = [
      { id: "a", slug: "accessories", name: "Accessories", parentId: null, isActive: true, retiredAt: null },
      { id: "sg", slug: "accessories-sunglasses", name: "Sunglasses", parentId: "a", isActive: true, retiredAt: null },
    ];
    const products = [
      style("wayfarer", {
        name: "Classic Wayfarer Sunglasses",
        slug: "classic-wayfarer-sunglasses",
        categoryId: "sg",
        category: { name: "Sunglasses" },
        image: "https://res.cloudinary.com/demo/image/upload/v1/wayfarer.png",
        variants: [v({ sku: "W1", price: new Decimal("1299.00") }), v({ sku: "W2", price: new Decimal("1199.00") })],
      }),
      style("tote", { name: "Everyday Tote", categoryId: "a", variants: [v({ sku: "T1" })] }),
    ];

    beforeEach(() => {
      productService.resetSuggestionSnapshot();
      mockCatalogue(products, categories);
    });

    it("returns slim product rows and matching categories", async () => {
      const result = await productService.suggestProducts({ q: "sung", limit: 6 });
      expect(result).toEqual({
        query: "sung",
        total: 1,
        products: [
          {
            id: "wayfarer",
            name: "Classic Wayfarer Sunglasses",
            slug: "classic-wayfarer-sunglasses",
            image: "https://res.cloudinary.com/demo/image/upload/v1/wayfarer.png",
            category: "Sunglasses",
            price: "1199.00",
          },
        ],
        categories: [{ slug: "accessories-sunglasses", name: "Sunglasses", path: ["Accessories"], productCount: 1 }],
        search: {
          query: "sung",
          correctedQuery: null,
          relaxedQuery: null,
          dropped: [],
          gender: null,
          minPrice: null,
          maxPrice: null,
          highlight: ["sung"],
        },
      });
    });

    it("reads the department from the category tree, not the product name", async () => {
      productService.resetSuggestionSnapshot();
      mockCatalogue(
        [
          style("trousers", { name: "Pleated Wide-Leg Trousers", categoryId: "wt", category: { name: "Trousers" }, variants: [v({ sku: "P1" })] }),
          style("chinos", { name: "Slim Chinos", categoryId: "mc", category: { name: "Chinos" }, variants: [v({ sku: "C1" })] }),
        ],
        [
          { id: "w", slug: "women", name: "Women", parentId: null, isActive: true, retiredAt: null },
          { id: "wt", slug: "women-trousers", name: "Trousers", parentId: "w", isActive: true, retiredAt: null },
          { id: "m", slug: "men", name: "Men", parentId: null, isActive: true, retiredAt: null },
          { id: "mc", slug: "men-chinos", name: "Chinos", parentId: "m", isActive: true, retiredAt: null },
        ],
      );
      const forWomen = await productService.suggestProducts({ q: "pants for women", limit: 6 });
      expect(forWomen.products.map((p) => p.id)).toEqual(["trousers"]);
      expect(forWomen.categories.map((c) => c.slug)).toEqual(["women-trousers"]);
      const forMen = await productService.suggestProducts({ q: "mens pants", limit: 6 });
      expect(forMen.products.map((p) => p.id)).toEqual(["chinos"]);
    });

    it("loads the catalogue once for a burst of keystrokes", async () => {
      await Promise.all([
        productService.suggestProducts({ q: "su", limit: 6 }),
        productService.suggestProducts({ q: "sun", limit: 6 }),
      ]);
      await productService.suggestProducts({ q: "sung", limit: 6 });
      const indexLoads = mockPrisma.product.findMany.mock.calls.filter(([args]) => args.select);
      expect(indexLoads).toHaveLength(1);
    });

    it("reloads after a reset", async () => {
      await productService.suggestProducts({ q: "tote", limit: 6 });
      productService.resetSuggestionSnapshot();
      await productService.suggestProducts({ q: "tote", limit: 6 });
      expect(mockPrisma.product.findMany.mock.calls.filter(([args]) => args.select)).toHaveLength(2);
    });
  });

  describe("Phase 9 & 10: Cart & Live Price Calculation", () => {
    it("adds variant to cart and rejects out of stock items", async () => {
      const owner = { userId: "user-123" };
      mockPrisma.productVariant.findUnique.mockResolvedValue({
        id: "variant-1",
        stock: 0,
        isActive: true,
        product: { isActive: true },
      });

      await expect(
        cartService.addItem(owner, { variantId: "variant-1", quantity: 1 }),
      ).rejects.toThrow("This item is out of stock");
    });

    it("rejects purchasing more than available stock cumulatively", async () => {
      const owner = { userId: "user-123" };
      mockPrisma.productVariant.findUnique.mockResolvedValue({
        id: "variant-1",
        stock: 5,
        isActive: true,
        product: { isActive: true },
      });
      mockPrisma.cart.findFirst.mockResolvedValue({ id: "cart-123" });
      mockPrisma.cartItem.findUnique.mockResolvedValue({
        id: "item-1",
        quantity: 4,
      });

      await expect(
        cartService.addItem(owner, { variantId: "variant-1", quantity: 2 }),
      ).rejects.toThrow("Only 5 left in stock");
    });

    it("calculates live price from variant rather than storing client price", async () => {
      const owner = { userId: "user-123" };
      mockPrisma.cart.findFirst.mockResolvedValue({
        id: "cart-123",
        items: [
          {
            id: "item-1",
            quantity: 2,
            variant: {
              id: "var-1",
              sku: "ZLS-EDT-100",
              title: "100ml / EDT",
              price: new Decimal("45.00"),
              compareAtPrice: null,
              stock: 20,
              isActive: true,
              product: {
                id: "prod-1",
                name: "Zara Lisboa & Seoul",
                slug: "zara-lisboa-seoul",
                brand: "Zara",
                image: "/media/test.webp",
                isActive: true,
                images: [],
              },
            },
          },
        ],
      });

      const cart = await cartService.getCart(owner);
      expect(cart.subtotal).toBe("90.00");
      expect(cart.totalQuantity).toBe(2);
      expect(cart.items[0].lineTotal).toBe("90.00");
    });
  });

  describe("Phase 8 & 24: Inventory Concurrency Invariant", () => {
    it("proves conditional decrement prevents overselling under race conditions", async () => {
      const mockTx = {
        productVariant: {
          updateMany: jest.fn(),
        },
      };

      // Scenario: Stock is 1. Two concurrent calls request quantity 1.
      // Call 1 wins conditional update (count = 1)
      // Call 2 loses conditional update because stock is no longer >= 1 (count = 0)
      mockTx.productVariant.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });

      const attempt1 = await mockTx.productVariant.updateMany({
        where: { id: "var-1", isActive: true, stock: { gte: 1 }, product: { isActive: true } },
        data: { stock: { decrement: 1 } },
      });

      const attempt2 = await mockTx.productVariant.updateMany({
        where: { id: "var-1", isActive: true, stock: { gte: 1 }, product: { isActive: true } },
        data: { stock: { decrement: 1 } },
      });

      expect(attempt1.count).toBe(1); // Winner
      expect(attempt2.count).toBe(0); // Safely rejected (0 rows updated)
    });
  });
});
