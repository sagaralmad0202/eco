// Shopping filters, sorting and facets (requirement.md §4 and §6).

const {
  colorFamilyForShade,
  parseSize,
  parseVariantTitle,
  sizeSortKey,
  discountPercent,
  queryCatalogue,
  catalogueFacets,
  suggestCatalogue,
} = require("../src/utils/catalogue");
const { COLOR_FAMILIES, SIZE_SYSTEMS, taxonomyRows } = require("../src/config/catalogue.constants");

function variant(overrides) {
  return {
    price: 999,
    compareAtPrice: null,
    discount: null,
    stock: 5,
    size: "M",
    sizeSystem: "ALPHA",
    sizeSort: 30,
    waist: null,
    inseam: null,
    colorName: "Black",
    colorFamily: "black",
    secondaryColorFamilies: [],
    ...overrides,
  };
}

function product(id, variants, overrides = {}) {
  return {
    id,
    name: id,
    brand: "Eco",
    isFeatured: false,
    fabric: null,
    patterns: [],
    occasions: [],
    attributes: {},
    publishedAt: "2026-11-01T00:00:00Z",
    categoryIds: ["tops"],
    typeName: "T-shirts",
    colorText: "",
    searchText: id.toLowerCase(),
    variants,
    ...overrides,
  };
}

const resolveCategories = (slugs) => slugs;
const run = (index, query) =>
  queryCatalogue(index, { page: 1, limit: 12, ...query }, { resolveCategories });

describe("colour families", () => {
  it.each([
    ["Jet Black", "black"],
    ["Off-white", "white"],
    ["Emerald Green", "green"],
    ["Light Blue", "blue"],
    ["Wine Red", "maroon"],
    ["Midnight Navy", "navy"],
    ["Bronze", "metallic"],
  ])("maps %s to %s", (shade, family) => {
    expect(colorFamilyForShade(shade)).toEqual({ family, confident: true });
  });

  it.each([
    ["Soft Sage", "green"],
    ["Sage Green", "green"],
    ["Mint Green", "green"],
    ["Dusty Blue", "blue"],
    ["Powder Blue", "blue"],
    ["Sky Blue", "blue"],
    ["Butter Yellow", "yellow"],
    ["Pastel Yellow", "yellow"],
    ["Blush Pink", "pink"],
    ["Dusty Rose", "pink"],
    ["Oatmeal", "beige"],
    ["Oatmeal Beige", "beige"],
    ["Sand", "beige"],
    ["Heather Grey", "grey"],
    ["Heather Gray", "grey"],
    ["Ivory", "white"],
    ["Peach", "peach"],
    ["Terracotta", "orange"],
    ["Rust", "orange"],
  ])("maps the Kids and Dresses & Sets shade %s to %s", (shade, family) => {
    expect(colorFamilyForShade(shade)).toEqual({ family, confident: true });
  });

  it("leaves unknown or ambiguous shades for the merchant", () => {
    expect(colorFamilyForShade("Coral Sunset")).toEqual({ family: null, confident: false });
    expect(colorFamilyForShade("Blue Green")).toEqual({ family: null, confident: false });
  });
});

describe("sizes", () => {
  it("reads supplier labels into systems", () => {
    expect(parseSize("M").sizeSystem).toBe("ALPHA");
    expect(parseSize("XXL").sizeSystem).toBe("ALPHA");
    expect(parseSize("W32/L30")).toMatchObject({ sizeSystem: "WAIST_INSEAM", waist: 32, inseam: 30 });
    expect(parseSize("UK 10").sizeSystem).toBe("DRESS_UK");
    expect(parseSize("3-6M").sizeSystem).toBe("AGE_MONTHS");
    expect(parseSize("One Size").sizeSystem).toBe("ONE_SIZE");
    // A bare number could be waist, chest or a brand size: unknown.
    expect(parseSize("32").sizeSystem).toBeNull();
    expect(parseSize("32", "WAIST")).toMatchObject({ sizeSystem: "WAIST", waist: 32 });
  });

  it("orders sizes by measurement, treating XXL as 2XL", () => {
    const order = ["L", "XS", "XXL", "M", "3XL"].sort(
      (a, b) => sizeSortKey({ size: a, sizeSystem: "ALPHA" }) - sizeSortKey({ size: b, sizeSystem: "ALPHA" }),
    );
    expect(order).toEqual(["XS", "M", "L", "XXL", "3XL"]);
  });

  it("splits legacy variant titles", () => {
    expect(parseVariantTitle("Emerald Green / S")).toMatchObject({
      colorName: "Emerald Green",
      colorFamily: "green",
      size: "S",
      sizeSystem: "ALPHA",
      needsReview: false,
    });
    expect(parseVariantTitle("Coral / M")).toMatchObject({ colorFamily: null, needsReview: true });
  });
});

describe("discounts", () => {
  it("uses the same variant's MRP and ignores invalid comparisons", () => {
    expect(discountPercent(700, 1000)).toBe(30);
    // Exact in paise: 0.29 * 100 is 28.999… in floating point.
    expect(discountPercent(71, 100)).toBe(29);
    expect(discountPercent(649, 1299)).toBe(50);
    // A saving under 1% is no saving to advertise.
    expect(discountPercent(995, 1000)).toBeNull();
    expect(discountPercent(1000, 1000)).toBeNull();
    expect(discountPercent(1000, null)).toBeNull();
    expect(discountPercent(1200, 1000)).toBeNull();
  });
});

describe("acceptance: Black + M + In stock", () => {
  const style = (blackM) =>
    product("tee", [
      variant({ colorName: "Black", colorFamily: "black", size: "S" }),
      variant({ colorName: "Blue", colorFamily: "blue", size: "M" }),
      ...(blackM ? [variant({ colorName: "Black", colorFamily: "black", size: "M", stock: blackM })] : []),
    ]);
  const query = { colors: "black", sizes: "M", inStock: true };

  it("excludes a style stocked only in Black/S and Blue/M", () => {
    expect(run([style(0)], query).total).toBe(0);
  });

  it("includes it once Black/M is replenished", () => {
    expect(run([style(3)], query).total).toBe(1);
  });

  it("never matches M because a shade name contains m", () => {
    const emerald = product("dress", [variant({ colorName: "Emerald", colorFamily: "green", size: "S" })]);
    expect(run([emerald], { sizes: "M" }).total).toBe(0);
  });

  it("matches an exact size within its system", () => {
    const uk = product("uk", [variant({ size: "M", sizeSystem: "BRAND_NUMERIC" })]);
    expect(run([uk], { sizes: "ALPHA:M" }).total).toBe(0);
    expect(run([uk], { sizes: "M" }).total).toBe(1);
  });
});

describe("acceptance: Navy + W32/L30 jeans", () => {
  const jeans = product("jeans", [
    variant({ colorFamily: "navy", size: "W32/L32", sizeSystem: "WAIST_INSEAM", waist: 32, inseam: 32 }),
    variant({ colorFamily: "black", size: "W32/L30", sizeSystem: "WAIST_INSEAM", waist: 32, inseam: 30 }),
  ]);

  it("needs colour and both measurements on one SKU", () => {
    expect(run([jeans], { colors: "navy", waist: "32", inseam: "30" }).total).toBe(0);
    expect(run([jeans], { colors: "black", waist: "32", inseam: "30" }).total).toBe(1);
    expect(run([jeans], { colors: "navy", sizes: "WAIST_INSEAM:W32/L32" }).total).toBe(1);
  });
});

describe("acceptance: price range and sort across pages", () => {
  const index = [499, 2499, 1799, 2999, 1500, 3200, 999].map((price, i) =>
    product(`p${i}`, [variant({ price })], { publishedAt: `2026-11-0${i + 1}T00:00:00Z` }),
  );

  it("includes a ₹2,499 garment before any price is set", () => {
    expect(run(index, {}).total).toBe(7);
  });

  it("respects both bounds and keeps price order across the page break", () => {
    const page1 = queryCatalogue(index, { page: 1, limit: 2, minPrice: 1500, maxPrice: 3000, sort: "price_asc" }, { resolveCategories });
    const page2 = queryCatalogue(index, { page: 2, limit: 2, minPrice: 1500, maxPrice: 3000, sort: "price_asc" }, { resolveCategories });
    expect(page1.total).toBe(4);
    expect([...page1.page, ...page2.page].map((m) => m.priceFrom)).toEqual([1500, 1799, 2499, 2999]);
  });

  it("prices each card from its cheapest matching variant", () => {
    const multi = product("multi", [variant({ price: 400, size: "S" }), variant({ price: 900, size: "L" })]);
    expect(run([multi], { sizes: "L" }).page[0].priceFrom).toBe(900);
    expect(run([multi], {}).page[0].priceFrom).toBe(400);
  });
});

describe("filters combine OR within, AND across", () => {
  const index = [
    product("navy-cotton", [variant({ colorFamily: "navy" })], { fabric: "cotton" }),
    product("black-cotton", [variant({ colorFamily: "black" })], { fabric: "cotton" }),
    product("navy-linen", [variant({ colorFamily: "navy" })], { fabric: "linen" }),
  ];

  it("ORs colours and ANDs fabric", () => {
    expect(run(index, { colors: "navy,black", fabrics: "cotton" }).total).toBe(2);
  });

  it("matches a secondary colour family on prints", () => {
    const floral = product("floral", [variant({ colorFamily: "blue", secondaryColorFamilies: ["pink"] })]);
    expect(run([floral], { colors: "pink" }).total).toBe(1);
  });

  it("filters by minimum discount and by the Sale collection", () => {
    const sale = product("sale", [variant({ price: 600, compareAtPrice: 1000, discount: 40 })]);
    const full = product("full", [variant({ price: 600 })]);
    expect(run([sale, full], { minDiscount: 30 }).page.map((m) => m.id)).toEqual(["sale"]);
    expect(run([sale, full], { collection: "sale" }).page.map((m) => m.id)).toEqual(["sale"]);
  });

  it("limits to the requested category subtree", () => {
    const kurta = product("kurta", [variant()], { categoryIds: ["kurta-sets"] });
    expect(run([kurta, ...index], { category: "kurta-sets" }).page.map((m) => m.id)).toEqual(["kurta"]);
  });
});

describe("facets", () => {
  const index = [
    product("a", [variant({ colorFamily: "black", size: "S", sizeSort: 20 }), variant({ colorFamily: "blue", size: "M", stock: 0 })]),
    product("b", [variant({ colorFamily: "black", size: "M", price: 2200 })], { categoryIds: ["shirts"] }),
  ];
  const facets = (query) =>
    catalogueFacets(index, { page: 1, limit: 12, ...query }, {
      resolveCategories,
      categoryAncestors: (id) => [id, "women"],
      colorFamilies: COLOR_FAMILIES,
      sizeSystems: SIZE_SYSTEMS,
    });

  it("counts each style once and keeps other options of the selected filter", () => {
    const f = facets({ sizes: "M" });
    expect(f.total).toBe(2);
    expect(f.sizes[0].values).toEqual([
      { value: "ALPHA:S", label: "S", count: 1 },
      { value: "ALPHA:M", label: "M", count: 2 },
    ]);
    // With M selected, colour counts come from M variants only (same SKU).
    expect(f.colors.map((c) => [c.id, c.count])).toEqual([["black", 1], ["blue", 1]]);
    expect(f.categories).toEqual({ tops: 1, shirts: 1, women: 2 });
  });

  it("only offers price buckets that have stock in them", () => {
    expect(facets({}).price.buckets.map((b) => b.id)).toEqual(["500-1000", "2000-plus"]);
  });
});

describe("category attribute filters (bags)", () => {
  const bag = (id, attributes) =>
    product(id, [variant({ size: "One Size", sizeSystem: "ONE_SIZE", sizeSort: 0 })], { attributes, categoryIds: ["bags"] });
  const index = [
    bag("tote", { bagType: "tote", bagSize: "large", closure: "zip", laptopFit: "14-inch" }),
    bag("backpack", { bagType: "backpack", bagSize: "large", closure: "zip", laptopFit: "15.6-inch" }),
    bag("wallet", { bagType: "wallet", bagSize: "mini", closure: "open", dimensions: { widthCm: 11 } }),
  ];
  const facets = (query) =>
    catalogueFacets(index, { page: 1, limit: 12, ...query }, {
      resolveCategories,
      categoryAncestors: (id) => [id],
      colorFamilies: COLOR_FAMILIES,
      sizeSystems: SIZE_SYSTEMS,
      attributeKeys: ["bagType", "bagSize", "closure", "laptopFit"],
    });

  it("ORs values within an attribute and ANDs across attributes, case-insensitively", () => {
    expect(run(index, { bagType: "Tote,backpack" }).page.map((p) => p.id)).toEqual(expect.arrayContaining(["tote", "backpack"]));
    expect(run(index, { bagType: "tote,backpack" }).total).toBe(2);
    expect(run(index, { bagType: "tote,backpack", laptopFit: "15.6-inch" }).page.map((p) => p.id)).toEqual(["backpack"]);
    expect(run(index, { bagSize: "medium" }).total).toBe(0);
  });

  it("counts each attribute without its own selection and skips non-filter keys", () => {
    const f = facets({ bagType: "wallet" });
    expect(f.total).toBe(1);
    const byKey = Object.fromEntries(f.attributes.map((a) => [a.key, a.values]));
    expect(byKey.bagType).toEqual([
      { value: "backpack", count: 1 },
      { value: "tote", count: 1 },
      { value: "wallet", count: 1 },
    ]);
    expect(byKey.bagSize).toEqual([{ value: "mini", count: 1 }]);
    expect(byKey.dimensions).toBeUndefined();
  });

  it("offers no attribute facets when the listing names no category", () => {
    const f = catalogueFacets(index, { page: 1, limit: 12 }, {
      resolveCategories, categoryAncestors: (id) => [id], colorFamilies: COLOR_FAMILIES, sizeSystems: SIZE_SYSTEMS,
    });
    expect(f.attributes).toEqual([]);
  });
});

describe("search", () => {
  const styled = (id, name, typeName, extra = {}) =>
    product(id, [variant({ price: extra.price ?? 999 })], {
      name,
      typeName,
      searchText: `${name} ${typeName} ${extra.text ?? ""}`.toLowerCase(),
      publishedAt: extra.publishedAt ?? "2026-11-01T00:00:00Z",
    });
  const index = [
    styled("wayfarer", "Classic Polarized Wayfarer Sunglasses", "Sunglasses", { price: 1299 }),
    styled("blue-light", "Minimalist Blue-Light Blocking Glasses", "Blue-Light Glasses", { price: 999 }),
    styled("kurta", "Women's Cotton Kurta", "Kurtas", { text: "women" }),
    styled("polo", "Men's Pique Polo", "Polos", { text: "men" }),
    styled("unsung", "Unsung Hero Tee", "T-shirts"),
  ];
  const ids = (query) => run(index, query).page.map((p) => p.id);

  it("matches words from their start, so men finds men's styles but not women's", () => {
    expect(ids({ search: "men" })).toEqual(["polo"]);
    expect(ids({ search: "women" })).toEqual(["kurta"]);
    expect(ids({ search: "sung" })).toEqual(["wayfarer"]);
    expect(ids({ search: "shirt" })).toEqual(["unsung"]);
    // A word inside a compound is not a word start: "glasses" is not "sunglasses".
    expect(ids({ search: "glasses" })).toEqual(["blue-light"]);
    expect(ids({ search: "sunglasses" })).toEqual(["wayfarer"]);
    expect(ids({ search: "blue-light glass" })).toEqual(["blue-light"]);
  });

  it("treats regular-expression characters as plain text", () => {
    expect(run(index, { search: "(" }).total).toBe(0);
    expect(run(index, { search: "c++ [x" }).total).toBe(0);
  });

  describe("suggestions", () => {
    const categories = [
      { slug: "men", name: "Men", path: [], productCount: 1 },
      { slug: "women", name: "Women", path: [], productCount: 1 },
      { slug: "men-shirts", name: "Shirts", path: ["Men"], productCount: 2 },
      { slug: "women-shirts", name: "Shirts", path: ["Women"], productCount: 3 },
      { slug: "accessories-sunglasses", name: "Sunglasses", path: ["Accessories", "Eyewear"], productCount: 1 },
      { slug: "accessories-sun-hats", name: "Sun Hats", path: ["Accessories"], productCount: 0 },
    ];
    const suggest = (text, options) => suggestCatalogue(index, text, { categories, resolveCategories, ...options });

    it("returns the shop's first results for the same words, with the shop's total", () => {
      const result = suggest("glasses", { limit: 1 });
      const shop = run(index, { search: "glasses" });
      expect(result.total).toBe(shop.total);
      expect(result.products.map((p) => p.product.id)).toEqual([shop.page[0].id]);
      expect(result.products[0].priceFrom).toBe(shop.page[0].priceFrom);
    });

    it("suggests categories whose names start with the last word, skipping empty ones", () => {
      expect(suggest("sun").categories.map((c) => c.slug)).toEqual(["accessories-sunglasses"]);
      expect(suggest("men").categories.map((c) => c.slug)).toEqual(["men"]);
    });

    it("uses earlier words to pick the department", () => {
      expect(suggest("men shirts").categories.map((c) => c.slug)).toEqual(["men-shirts"]);
      expect(suggest("shirts").categories.map((c) => c.slug)).toEqual(["women-shirts", "men-shirts"]);
    });

    it("returns nothing for an empty query", () => {
      expect(suggest("   ")).toEqual({ total: 0, products: [], categories: [], search: null });
    });
  });
});

describe("taxonomy", () => {
  it("gives every category a unique stable slug", () => {
    const slugs = taxonomyRows().map((r) => r.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toEqual(expect.arrayContaining(["women-kurta-sets", "women-dresses", "men-blazers", "women-t-shirts"]));
    expect(slugs).toEqual(expect.arrayContaining([
      "accessories", "accessories-bags", "accessories-handbags", "accessories-tote-bags", "accessories-backpacks",
      "accessories-sling-and-crossbody-bags", "accessories-laptop-bags", "accessories-wallets",
      "accessories-eyewear", "accessories-sunglasses", "accessories-blue-light-glasses",
    ]));
  });

  it("opens Kids with Baby clothing and Girls, Boys and Unisex clothing", () => {
    const rows = taxonomyRows();
    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    for (const slug of [
      "kids", "kids-baby-clothing", "kids-baby-rompers", "kids-baby-sleepsuits", "kids-baby-jablas",
      "kids-baby-tops", "kids-baby-leggings", "kids-baby-clothing-sets",
      "kids-clothing", "kids-t-shirts", "kids-shirts", "kids-tops", "kids-dresses",
      "kids-jeans", "kids-trousers", "kids-shorts", "kids-skirts", "kids-dungarees",
      "kids-co-ords", "kids-indian-wear", "kids-sweaters", "kids-jackets",
      "kids-activewear", "kids-nightwear",
    ]) {
      expect(bySlug.get(slug)).toMatchObject({ isActive: true });
    }
    expect(bySlug.get("kids-baby-clothing")).toMatchObject({
      sizeSystems: ["AGE_MONTHS"],
      filters: ["sleeve", "fastening", "packCount"],
    });
    expect(bySlug.get("kids-clothing")).toMatchObject({
      sizeSystems: ["AGE_YEARS"],
      filters: ["sleeve", "fastening", "packCount"],
    });
    const kidsClothingTypes = rows.filter((r) => r.parentSlug === "kids-clothing");
    expect(kidsClothingTypes).toHaveLength(15);
    expect(kidsClothingTypes.every((r) => r.isActive)).toBe(true);
  });

  it("keeps Women → Dresses & Sets open", () => {
    const bySlug = new Map(taxonomyRows().map((r) => [r.slug, r]));
    for (const slug of ["women", "women-dresses-sets", "women-dresses", "women-jumpsuits", "women-playsuits"]) {
      expect(bySlug.get(slug)).toMatchObject({ isActive: true });
    }
  });
});
