const { Prisma } = require("@prisma/client");

const mockPrisma = {
  product: { findUnique: jest.fn() },
  wishlist: {
    count: jest.fn(),
    createMany: jest.fn(),
    findMany: jest.fn(),
    deleteMany: jest.fn(),
  },
};

jest.mock("../src/lib/prisma", () => mockPrisma);

const wishlistService = require("../src/services/wishlist.service");

const USER_ID = "8c04efed-21f2-4389-9782-e4ec3aacd702";
const PRODUCT_ID = "57e0d023-87fe-4c40-98c4-4b6f93ab1831";
const WISHLIST_ID = "f1c82066-7038-455c-a079-cc017f87236d";

function makeEntry(overrides = {}) {
  return {
    id: WISHLIST_ID,
    userId: USER_ID,
    productId: PRODUCT_ID,
    createdAt: new Date("2026-08-12T08:00:00.000Z"),
    product: {
      id: PRODUCT_ID,
      name: "Linen Blazer",
      slug: "linen-blazer",
      brand: "Eco",
      image: "/media/products/linen-blazer.webp",
      isActive: true,
      images: [],
      variants: [
        {
          price: new Prisma.Decimal("95.00"),
          compareAtPrice: new Prisma.Decimal("125.00"),
          stock: 3,
        },
        {
          price: new Prisma.Decimal("105.00"),
          compareAtPrice: null,
          stock: 0,
        },
      ],
    },
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPrisma.product.findUnique.mockResolvedValue({
    id: PRODUCT_ID,
    isActive: true,
  });
  mockPrisma.wishlist.findMany.mockResolvedValue([makeEntry()]);
  mockPrisma.wishlist.createMany.mockResolvedValue({ count: 1 });
  mockPrisma.wishlist.deleteMany.mockResolvedValue({ count: 1 });
});

describe("listWishlist", () => {
  test("lists only the user rows newest first and serialises card data", async () => {
    const result = await wishlistService.listWishlist(USER_ID);

    expect(mockPrisma.wishlist.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    );
    expect(mockPrisma.wishlist.findMany.mock.calls[0][0]).not.toHaveProperty("take");
    expect(result).toEqual([
      expect.objectContaining({
        id: WISHLIST_ID,
        addedAt: new Date("2026-08-12T08:00:00.000Z"),
        product: expect.objectContaining({
          id: PRODUCT_ID,
          image: "http://localhost:5000/media/products/linen-blazer.webp",
          priceFrom: "95.00",
          compareAtPrice: "125.00",
          inStock: true,
          available: true,
        }),
      }),
    ]);
  });

  test("falls back to the first gallery image", async () => {
    const entry = makeEntry();
    entry.product.image = null;
    entry.product.images = [{ url: "https://images.example/blazer.webp" }];
    mockPrisma.wishlist.findMany.mockResolvedValue([entry]);

    const result = await wishlistService.listWishlist(USER_ID);

    expect(result[0].product.image).toBe("https://images.example/blazer.webp");
  });
});

describe("pageOfWishlist", () => {
  test("reads one page of the user's rows and counts all of them", async () => {
    mockPrisma.wishlist.count.mockResolvedValue(45);

    const result = await wishlistService.pageOfWishlist(USER_ID, { page: 3, limit: 20 });

    expect(mockPrisma.wishlist.count).toHaveBeenCalledWith({ where: { userId: USER_ID } });
    expect(mockPrisma.wishlist.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_ID }, skip: 40, take: 20 }),
    );
    expect(result.items).toHaveLength(1);
    expect(result.pagination).toMatchObject({ page: 3, limit: 20, total: 45, totalPages: 3 });
  });
});

describe("addItem", () => {
  test("saves an active product, and saving it again changes nothing", async () => {
    await wishlistService.addItem(USER_ID, { productId: PRODUCT_ID });

    expect(mockPrisma.wishlist.createMany).toHaveBeenCalledWith({
      data: [{ userId: USER_ID, productId: PRODUCT_ID }],
      skipDuplicates: true,
    });
  });

  test.each([null, { id: PRODUCT_ID, isActive: false }])(
    "rejects a missing or inactive product",
    async (product) => {
      mockPrisma.product.findUnique.mockResolvedValue(product);

      await expect(
        wishlistService.addItem(USER_ID, { productId: PRODUCT_ID }),
      ).rejects.toMatchObject({
        statusCode: 404,
        message: "Product not found",
      });
      expect(mockPrisma.wishlist.createMany).not.toHaveBeenCalled();
    },
  );
});

describe("removeItem", () => {
  test("deletes with ownership in the query", async () => {
    await wishlistService.removeItem(USER_ID, PRODUCT_ID);

    expect(mockPrisma.wishlist.deleteMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, productId: PRODUCT_ID },
    });
  });

  test("returns 404 when the product is not in this user's wishlist", async () => {
    mockPrisma.wishlist.deleteMany.mockResolvedValue({ count: 0 });

    await expect(
      wishlistService.removeItem(USER_ID, PRODUCT_ID),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "That product is not in your wishlist",
    });
  });
});

describe("toggleItem", () => {
  test("removes an existing item", async () => {
    const result = await wishlistService.toggleItem(USER_ID, {
      productId: PRODUCT_ID,
    });

    expect(mockPrisma.wishlist.deleteMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, productId: PRODUCT_ID },
    });
    expect(mockPrisma.wishlist.createMany).not.toHaveBeenCalled();
    expect(result.saved).toBe(false);
  });

  test("adds a missing item", async () => {
    mockPrisma.wishlist.deleteMany.mockResolvedValue({ count: 0 });

    const result = await wishlistService.toggleItem(USER_ID, {
      productId: PRODUCT_ID,
    });

    expect(mockPrisma.wishlist.createMany).toHaveBeenCalled();
    expect(result.saved).toBe(true);
  });
});

describe("clearWishlist", () => {
  test("clears only the authenticated user's rows and returns the count", async () => {
    mockPrisma.wishlist.deleteMany.mockResolvedValue({ count: 4 });

    await expect(wishlistService.clearWishlist(USER_ID)).resolves.toBe(4);
    expect(mockPrisma.wishlist.deleteMany).toHaveBeenCalledWith({
      where: { userId: USER_ID },
    });
  });
});
