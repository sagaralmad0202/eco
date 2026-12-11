const request = require("supertest");

jest.mock("../src/services/product.service", () => ({
  listProducts: jest.fn(async () => ({ items: [], pagination: { total: 0 }, notice: null })),
  listFacets: jest.fn(async () => ({ total: 0 })),
  listCategories: jest.fn(async () => []),
  getCategory: jest.fn(async (slug) => ({ slug, status: "retired" })),
  getProductBySlug: jest.fn(async (slug) => ({ slug })),
  suggestProducts: jest.fn(async ({ q }) => ({ query: q, total: 0, products: [], categories: [] })),
  createProduct: jest.fn(),
}));

const productService = require("../src/services/product.service");
const app = require("../src/app");

describe("product routes", () => {
  beforeEach(() => jest.clearAllMocks());

  it("routes /facets and /categories/:slug before the product slug", async () => {
    await request(app).get("/api/products/facets?colors=navy&sizes=ALPHA:M").expect(200);
    expect(productService.listFacets).toHaveBeenCalledWith(
      expect.objectContaining({ colors: "navy", sizes: "ALPHA:M", page: 1, limit: 12 }),
    );
    expect(productService.getProductBySlug).not.toHaveBeenCalled();

    const res = await request(app).get("/api/products/categories/bags").expect(200);
    expect(res.body.data).toEqual({ slug: "bags", status: "retired" });
  });

  it("passes category attribute filters through validation", async () => {
    await request(app).get("/api/products?category=accessories-bags&bagType=tote,backpack&laptopFit=15.6-inch").expect(200);
    expect(productService.listProducts).toHaveBeenCalledWith(
      expect.objectContaining({ bagType: "tote,backpack", laptopFit: "15.6-inch" }),
    );
  });

  it("applies no default price bounds or sort", async () => {
    await request(app).get("/api/products").expect(200);
    const query = productService.listProducts.mock.calls[0][0];
    expect(query.minPrice).toBeUndefined();
    expect(query.maxPrice).toBeUndefined();
    expect(query.sort).toBeUndefined();
  });

  it("serves suggestions before the product slug route, cacheable for 30 seconds", async () => {
    const res = await request(app).get("/api/products/suggestions?q=%20sung%20&limit=4").expect(200);
    expect(productService.suggestProducts).toHaveBeenCalledWith({ q: "sung", limit: 4 });
    expect(productService.getProductBySlug).not.toHaveBeenCalled();
    expect(res.body.data).toEqual({ query: "sung", total: 0, products: [], categories: [] });
    expect(res.headers["cache-control"]).toBe("public, max-age=30");
  });

  it("defaults the suggestion limit and rejects an empty or oversized request", async () => {
    await request(app).get("/api/products/suggestions?q=tote").expect(200);
    expect(productService.suggestProducts).toHaveBeenCalledWith({ q: "tote", limit: 6 });
    await request(app).get("/api/products/suggestions?q=%20%20").expect(400);
    await request(app).get("/api/products/suggestions").expect(400);
    await request(app).get("/api/products/suggestions?q=tote&limit=50").expect(400);
    expect(productService.suggestProducts).toHaveBeenCalledTimes(1);
  });

  it("rejects an inverted price range", async () => {
    await request(app).get("/api/products?minPrice=3000&maxPrice=1500").expect(400);
    expect(productService.listProducts).not.toHaveBeenCalled();
  });
});
