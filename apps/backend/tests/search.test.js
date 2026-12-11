// Shopper search: synonyms, spelling, department and price words, and
// close matches instead of empty pages (utils/search.js via utils/catalogue.js).

const { queryCatalogue, catalogueFacets, suggestCatalogue } = require("../src/utils/catalogue");
const { stem, normalise, extractPrice, editDistance, parseSearch, searchIndex } = require("../src/utils/search");
const { COLOR_FAMILIES, SIZE_SYSTEMS } = require("../src/config/catalogue.constants");

const DEPARTMENTS = { women: "Women", men: "Men", accessories: "Accessories" };

function item(id, name, typeName, { department = "women", group, price = 999, color = "Black", family = "black", description = "" } = {}) {
  return {
    id,
    name,
    slug: id,
    brand: "Eco",
    isFeatured: false,
    fabric: null,
    patterns: [],
    occasions: [],
    attributes: {},
    publishedAt: "2026-11-01T00:00:00Z",
    categoryIds: [id],
    typeName,
    colorText: `${color} ${family}`.toLowerCase(),
    description,
    department,
    categoryPath: [DEPARTMENTS[department], group, typeName].filter(Boolean),
    variants: [
      {
        price,
        compareAtPrice: null,
        discount: null,
        stock: 5,
        size: "M",
        sizeSystem: "ALPHA",
        sizeSort: 30,
        waist: null,
        inseam: null,
        colorName: color,
        colorFamily: family,
        secondaryColorFamilies: [],
      },
    ],
  };
}

const BOTTOMS = "Jeans & Bottomwear";
const index = [
  item("trousers", "High-Waisted Pleated Wide-Leg Trousers", "Trousers", { group: BOTTOMS, price: 1599 }),
  item("chinos", "Tailored Ankle-Length Chino Trousers", "Trousers", { group: BOTTOMS, price: 1299 }),
  item("jeans", "High-Rise Straight-Leg Jeans", "Jeans", {
    group: BOTTOMS,
    price: 1499,
    color: "Indigo",
    family: "blue",
    description: "Sturdy organic cotton denim.",
  }),
  item("palazzos", "Relaxed Wide-Leg Cotton Palazzos", "Palazzos", { group: BOTTOMS, price: 1099 }),
  item("women-tee", "Ivory Cotton Crew-Neck T-Shirt", "T-shirts", { group: "Tops & Shirts", price: 219, color: "Ivory", family: "white" }),
  item("tunic", "Mustard Cotton Tunic", "Tunics", { group: "Tops & Shirts", price: 417, color: "Mustard", family: "yellow" }),
  item("men-tee", "Men's Cotton Crew-Neck T-Shirt", "T-shirts", { department: "men", group: "T-shirts & Shirts", price: 549 }),
  item("casual-shirt", "Men's Cotton Oxford Casual Shirt", "Casual Shirts", { department: "men", group: "T-shirts & Shirts", price: 1099, color: "Navy", family: "navy" }),
  item("kurta", "Men's Straight Cotton Kurta", "Kurtas", { department: "men", group: "Indian Wear", price: 1199 }),
  item("wallet", "Classic Bifold Leather Wallet", "Wallets", {
    department: "accessories",
    group: "Bags",
    price: 899,
    color: "Brown",
    family: "brown",
    description: "Folds flat enough for a trouser pocket.",
  }),
  item("wayfarer", "Classic Polarized Wayfarer Sunglasses", "Sunglasses", { department: "accessories", group: "Eyewear", price: 1299 }),
  item("backpack", "Minimalist Everyday Laptop Backpack", "Backpacks", {
    department: "accessories",
    group: "Bags",
    price: 2499,
    description: "A padded pocket keeps your sunglasses safe.",
  }),
];

const resolveCategories = (slugs) => slugs;
const run = (query) => queryCatalogue(index, { page: 1, limit: 24, ...query }, { resolveCategories });
const ids = (search) => run({ search }).page.map((p) => p.id);
const searchOf = (search) => run({ search }).search;

describe("reading words", () => {
  it("treats singular and plural alike", () => {
    expect(["shirts", "dresses", "glasses", "accessories", "jeans", "kurtis", "dhotis", "mundus"].map(stem)).toEqual([
      "shirt", "dress", "glass", "accessory", "jean", "kurti", "dhoti", "mundu",
    ]);
    expect(stem("hoodies")).toBe(stem("hoodie"));
    expect(stem("lenses")).toBe(stem("lens"));
  });

  it("drops accents and apostrophes, and reads rupee amounts", () => {
    expect(normalise("Men’s Piqué Polo ₹1,299")).toBe("mens pique polo  rs 1299");
  });

  it("counts a swapped pair of letters as one typo", () => {
    expect(editDistance("tshrit", "tshirt", 2)).toBe(1);
    expect(editDistance("plazo", "palazzo", 2)).toBe(2);
  });

  it.each([
    ["shirts under 1k", { max: 1000 }],
    ["below ₹1,500", { max: 1500 }],
    ["less than 999 rs", { max: 999 }],
    ["above 2000", { min: 2000 }],
    ["between 500 and 1000", { min: 500, max: 1000 }],
    ["kurta 800-1500", { min: 800, max: 1500 }],
    ["rs 1.5k to 3k", { min: 1500, max: 3000 }],
  ])("reads the price in %s", (text, price) => {
    expect(extractPrice(normalise(text)).price).toEqual({ min: undefined, max: undefined, ...price });
  });

  it("does not read a size range as a price", () => {
    expect(extractPrice(normalise("jeans 30-32")).price).toBeNull();
  });

  it("joins words the catalogue writes as one, and ignores filler words", () => {
    const plan = parseSearch("show me t shirt for men", searchIndex(index));
    expect(plan.parts.map((p) => p.surface)).toEqual(["tshirt", "for men"]);
    expect(plan.gender).toBe("men");
  });
});

describe("matching", () => {
  it("finds trousers, chinos and jeans for pants, closest first", () => {
    const found = ids("pants");
    expect(found.slice(0, 2).sort()).toEqual(["chinos", "trousers"]);
    expect(found).toEqual(expect.arrayContaining(["jeans", "palazzos"]));
    expect(found).not.toContain("women-tee");
    expect(searchOf("pants")).toMatchObject({ correctedQuery: null, relaxedQuery: null });
  });

  it("reads a product type as that type, and a group word as the whole group", () => {
    // Every bottom is filed under "Jeans & Bottomwear"; "jeans" still means jeans.
    expect(ids("jeans")).toEqual(["jeans"]);
    expect(ids("bottomwear").sort()).toEqual(["chinos", "jeans", "palazzos", "trousers"]);
    expect(ids("bags").sort()).toEqual(["backpack", "wallet"]);
  });

  it("ranks a word of its own above half of a hyphenated word", () => {
    expect(ids("shirts")[0]).toBe("casual-shirt");
    expect(ids("shirts")).toEqual(expect.arrayContaining(["men-tee", "women-tee"]));
  });

  it("understands everyday words for the same thing", () => {
    expect(ids("shades")).toEqual(["wayfarer"]);
    expect(ids("goggles")).toEqual(["wayfarer"]);
    expect(ids("mens tees")).toEqual(["men-tee"]);
    expect(ids("purse")).toEqual(["wallet"]);
    expect(ids("rucksack")).toEqual(["backpack"]);
  });

  it("reads t shirt, tshirt and t-shirts as the same word", () => {
    for (const text of ["t shirt", "tshirt", "t-shirts", "T-Shirt"]) {
      expect(ids(text).sort()).toEqual(["men-tee", "women-tee"]);
    }
  });

  it("uses the department for men and women, keeping unisex accessories", () => {
    expect(ids("tshirt for women")).toEqual(["women-tee"]);
    expect(ids("men").sort()).toEqual(["casual-shirt", "kurta", "men-tee"]);
    expect(ids("wallet for men")).toEqual(["wallet"]);
    // The women's styles' names never say "women"; their department does.
    expect(ids("women jeans")).toEqual(["jeans"]);
  });

  it("applies a price from the words", () => {
    expect(ids("tshirt under 500")).toEqual(["women-tee"]);
    expect(ids("under 1k").sort()).toEqual(["men-tee", "tunic", "wallet", "women-tee"]);
    expect(searchOf("tshirt under 500")).toMatchObject({ maxPrice: 500, minPrice: null });
  });

  it("lets a price filter from the page win over the words", () => {
    const result = run({ search: "tshirt under 500", minPrice: 500, maxPrice: 600 });
    expect(result.page.map((p) => p.id)).toEqual(["men-tee"]);
  });

  it("matches the start of a word while it is typed, never the middle", () => {
    expect(ids("sung")).toEqual(["wayfarer"]);
    expect(ids("trou").sort()).toEqual(["chinos", "trousers"]);
    expect(ids("men")).not.toContain("trousers");
  });

  it("looks at descriptions only when names, types and categories find nothing", () => {
    expect(ids("organic")).toEqual(["jeans"]);
    // The backpack's description mentions sunglasses, but a real pair exists.
    expect(ids("sunglasses")).toEqual(["wayfarer"]);
  });
});

describe("spelling", () => {
  it.each([
    ["jens", "jeans", ["jeans"]],
    ["trousr", "trouser", ["chinos", "trousers"]],
    ["tshrit", "tshirt", ["men-tee", "women-tee"]],
    ["plazo", "palazzo", ["palazzos"]],
    ["walet", "wallet", ["wallet"]],
  ])("corrects %s to %s", (typed, corrected, expected) => {
    expect(ids(typed).sort()).toEqual(expected);
    expect(searchOf(typed).correctedQuery).toBe(corrected);
  });

  it("corrects department words and shows the reading in a natural order", () => {
    expect(ids("wemen jeans")).toEqual(["jeans"]);
    expect(searchOf("wemen jeans").correctedQuery).toBe("jeans for women");
  });

  it("leaves short words and real words alone", () => {
    expect(searchOf("tee").correctedQuery).toBeNull();
    expect(searchOf("kurta").correctedQuery).toBeNull();
  });
});

describe("close matches instead of an empty page", () => {
  it("drops the department when nothing fits it", () => {
    expect(ids("pants for men")[0]).toMatch(/trousers|chinos/);
    // The wallet's description mentions a trouser pocket; a synonym never matches descriptions.
    expect(ids("pants for men")).not.toContain("wallet");
    expect(searchOf("pants for men")).toMatchObject({ relaxedQuery: "pants", dropped: ["for men"] });
  });

  it("keeps the kind of product over a colour or price", () => {
    expect(ids("red jeans")).toEqual(["jeans"]);
    expect(searchOf("red jeans")).toMatchObject({ relaxedQuery: "jeans", dropped: ["red"] });
    expect(ids("tshirt for men under 500")).toEqual(["men-tee"]);
    expect(searchOf("tshirt for men under 500")).toMatchObject({
      relaxedQuery: "tshirt for men",
      dropped: ["under ₹500"],
    });
  });

  it("still finds nothing for words unlike anything in the shop", () => {
    expect(run({ search: "zzqx" }).total).toBe(0);
    expect(run({ search: "for the" }).total).toBe(0);
    expect(searchOf("zzqx").relaxedQuery).toBeNull();
  });

  it("gives facets the same reading as the list", () => {
    const facets = catalogueFacets(index, { page: 1, limit: 24, search: "pants for men" }, {
      resolveCategories,
      categoryAncestors: (id) => [id],
      colorFamilies: COLOR_FAMILIES,
      sizeSystems: SIZE_SYSTEMS,
    });
    expect(facets.total).toBe(run({ search: "pants for men" }).total);
  });
});

describe("search box", () => {
  const categories = [
    { slug: "women", name: "Women", path: [], productCount: 6 },
    { slug: "women-jeans-bottomwear", name: BOTTOMS, path: ["Women"], productCount: 4 },
    { slug: "women-trousers", name: "Trousers", path: ["Women", BOTTOMS], productCount: 2 },
    { slug: "women-jeans", name: "Jeans", path: ["Women", BOTTOMS], productCount: 1 },
    { slug: "women-t-shirts", name: "T-shirts", path: ["Women", "Tops & Shirts"], productCount: 1 },
    { slug: "men", name: "Men", path: [], productCount: 2 },
    { slug: "men-t-shirts", name: "T-shirts", path: ["Men", "T-shirts & Shirts"], productCount: 1 },
    { slug: "accessories-wallets", name: "Wallets", path: ["Accessories", "Bags"], productCount: 1 },
  ];
  const suggest = (text) => suggestCatalogue(index, text, { categories, resolveCategories });

  it("suggests the categories the words mean, closest first", () => {
    expect(suggest("pants").categories[0].slug).toBe("women-trousers");
    // A category named only "Jeans" before one that also lists bottomwear.
    expect(suggest("jeans").categories.map((c) => c.slug)).toEqual(["women-jeans", "women-jeans-bottomwear"]);
    expect(suggest("tees for men").categories.map((c) => c.slug)).toEqual(["men-t-shirts"]);
    expect(suggest("purse").categories.map((c) => c.slug)).toEqual(["accessories-wallets"]);
  });

  it("returns the shop's reading, with words to highlight", () => {
    const result = suggest("jens");
    expect(result.search.correctedQuery).toBe("jeans");
    expect(result.search.highlight).toEqual(expect.arrayContaining(["jeans"]));
    expect(result.total).toBe(run({ search: "jens" }).total);
  });
});
