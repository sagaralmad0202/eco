const request = require("supertest");

jest.mock("../src/services/product.service", () => ({
  listProducts: jest.fn(async () => ({ items: [], pagination: { total: 0 }, notice: null })),
  listFacets: jest.fn(async () => ({ total: 0 })),
  listCategories: jest.fn(async () => []),
  getCategory: jest.fn(async (slug) => ({ slug, status: "retired" })),
  getProductBySlug: jest.fn(async (slug) => ({ slug })),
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

  it("rejects an inverted price range", async () => {
    await request(app).get("/api/products?minPrice=3000&maxPrice=1500").expect(400);
    expect(productService.listProducts).not.toHaveBeenCalled();
  });
});
