// Clothing catalogue rules (requirement.md §1–§5): departments, colour
// families, size systems and filter vocabularies. Slugs and IDs here are
// stable — URLs, saved filters and the mobile app depend on them — so add new
// values rather than renaming existing ones.

// ---------------------------------------------------------------------------
// Departments → categories → product types
// ---------------------------------------------------------------------------

function types(prefix, names) {
  return names.map((name) => ({
    name,
    slug: `${prefix}-${name
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}`,
  }));
}

const ALPHA = "ALPHA";

// `sizeSystems` lists the size systems a category's products may use, so a
// client can show the right size groups; `filters` lists the garment-specific
// attribute filters (keys of Product.attributes) that apply.
const DEPARTMENTS = [
  {
    slug: "women",
    name: "Women",
    isActive: true,
    categories: [
      {
        slug: "women-tops-shirts",
        name: "Tops & Shirts",
        sizeSystems: [ALPHA, "CHEST", "DRESS_UK", "DRESS_EU", "BRAND_NUMERIC"],
        filters: ["fit", "neckline", "sleeve", "length"],
        types: types("women", ["T-shirts", "Polos", "Tank Tops", "Crop Tops", "Blouses", "Shirts", "Tunics"]),
      },
      {
        slug: "women-jeans-bottomwear",
        name: "Jeans & Bottomwear",
        sizeSystems: [ALPHA, "WAIST", "WAIST_INSEAM", "DRESS_UK", "DRESS_EU"],
        filters: ["rise", "legShape", "stretch", "wash", "length"],
        types: types("women", ["Jeans", "Trousers", "Leggings", "Jeggings", "Shorts", "Skirts", "Palazzos", "Culottes"]),
      },
      {
        slug: "women-dresses-sets",
        name: "Dresses & Sets",
        sizeSystems: [ALPHA, "DRESS_UK", "DRESS_EU", "BRAND_NUMERIC"],
        filters: ["length", "silhouette", "neckline", "sleeve", "closure"],
        types: types("women", ["Dresses", "Jumpsuits", "Playsuits", "Co-ord Sets"]),
      },
      {
        slug: "women-indian-wear",
        name: "Indian Wear",
        sizeSystems: [ALPHA, "CHEST", "BRAND_NUMERIC", "ONE_SIZE", "LENGTH"],
        filters: ["kurtaShape", "length", "sleeve", "neckline", "work", "setContents", "stitching", "drape", "blousePiece"],
        types: types("women", [
          "Kurtas & Kurtis", "Kurta Sets", "Suit Sets", "Sarees", "Saree Blouses",
          "Lehenga Sets", "Salwars", "Churidars", "Dupattas", "Dress Materials",
        ]),
      },
      {
        slug: "women-knitwear-outerwear",
        name: "Knitwear & Outerwear",
        sizeSystems: [ALPHA, "CHEST", "DRESS_UK", "DRESS_EU"],
        filters: ["fit", "neckline", "sleeve", "length", "lining", "hood", "closure"],
        types: types("women", ["Sweaters", "Cardigans", "Sweatshirts", "Hoodies", "Jackets", "Coats", "Blazers"]),
      },
      {
        slug: "women-activewear",
        name: "Activewear",
        sizeSystems: [ALPHA],
        filters: ["activity", "fit", "stretch", "length", "features"],
        types: types("women", ["Sports Tops", "Workout Tights", "Track Pants", "Sports Shorts", "Tracksuits"]),
      },
      {
        slug: "women-sleep-lounge",
        name: "Sleep & Lounge",
        sizeSystems: [ALPHA],
        filters: ["sleeve", "setContents"],
        types: types("women", ["Nightdresses", "Pyjama Sets", "Loungewear Sets"]),
      },
    ],
  },
  {
    slug: "men",
    name: "Men",
    isActive: true,
    categories: [
      {
        slug: "men-t-shirts-shirts",
        name: "T-shirts & Shirts Complete Lineup",
        sizeSystems: [ALPHA, "COLLAR", "CHEST"],
        filters: ["fit", "neckline", "sleeve", "length"],
        types: types("men", ["T-shirts", "Polos", "Casual Shirts", "Formal Shirts"]),
      },
      {
        slug: "men-jeans-bottomwear",
        name: "Jeans & Bottomwear",
        sizeSystems: [ALPHA, "WAIST", "WAIST_INSEAM"],
        filters: ["rise", "legShape", "stretch", "wash", "length"],
        types: types("men", ["Jeans", "Chinos", "Formal Trousers", "Cargos", "Shorts"]),
      },
      {
        slug: "men-indian-wear",
        name: "Indian Wear",
        sizeSystems: [ALPHA, "CHEST", "ONE_SIZE", "LENGTH"],
        filters: ["kurtaShape", "length", "sleeve", "neckline", "work", "setContents"],
        types: types("men", ["Kurtas", "Kurta-Pyjama Sets", "Nehru Jackets", "Sherwanis", "Dhotis", "Mundus", "Veshtis", "Lungis"]),
      },
      {
        slug: "men-tailoring-sets",
        name: "Tailoring & Sets",
        sizeSystems: [ALPHA, "CHEST", "WAIST"],
        filters: ["fit", "length", "lining", "closure"],
        types: types("men", ["Suits", "Blazers", "Waistcoats", "Co-ord Sets"]),
      },
      {
        slug: "men-knitwear-outerwear",
        name: "Knitwear & Outerwear",
        sizeSystems: [ALPHA, "CHEST"],
        filters: ["fit", "neckline", "sleeve", "length", "lining", "hood", "closure"],
        types: types("men", ["Sweaters", "Cardigans", "Sweatshirts", "Hoodies", "Jackets", "Coats"]),
      },
      {
        slug: "men-activewear",
        name: "Activewear",
        sizeSystems: [ALPHA],
        filters: ["activity", "fit", "stretch", "length", "features"],
        types: types("men", ["Training Tees", "Jerseys", "Joggers", "Track Pants", "Sports Shorts", "Tracksuits"]),
      },
      {
        slug: "men-sleep-lounge",
        name: "Sleep & Lounge",
        sizeSystems: [ALPHA],
        filters: ["sleeve", "setContents"],
        types: types("men", ["Pyjamas", "Lounge Sets"]),
      },
    ],
  },
  {
    // Bags and eyewear belong to Accessories (requirement "Assortment
    // decision", §1). Both are One Size; a bag's dimensions and capacity, and
    // a frame's lens width, bridge and temple length, live in Product.attributes.
    slug: "accessories",
    name: "Accessories",
    isActive: true,
    categories: [
      {
        slug: "accessories-bags",
        name: "Bags",
        sizeSystems: ["ONE_SIZE"],
        filters: ["bagType", "bagSize", "material", "closure", "strapType", "laptopFit"],
        types: types("accessories", [
          "Handbags", "Tote Bags", "Backpacks", "Sling & Crossbody Bags", "Laptop Bags", "Wallets",
        ]),
      },
      {
        slug: "accessories-eyewear",
        name: "Eyewear",
        sizeSystems: ["ONE_SIZE"],
        // requirement §4: lens type and UV protection for eyewear.
        filters: ["lensType", "uvProtection", "frameMaterial", "frameShape"],
        types: types("accessories", ["Sunglasses", "Blue-Light Glasses"]),
      },
    ],
  },
  {
    // Opened on 2026-12-12 with Baby clothing, which has stock, studio photos
    // and an age-band size chart (requirement "Assortment decision").
    slug: "kids",
    name: "Kids",
    isActive: true,
    categories: [
      {
        slug: "kids-baby-clothing",
        name: "Baby clothing",
        sizeSystems: ["AGE_MONTHS"],
        filters: ["sleeve", "fastening", "packCount"],
        types: types("kids-baby", ["Rompers", "Sleepsuits", "Jablas", "Tops", "Leggings", "Clothing Sets"]),
      },
      {
        // Held back until it has its own stock, photos and size charts. A
        // category's `isActive: false` overrides its department's.
        slug: "kids-clothing",
        name: "Girls, Boys and Unisex clothing",
        isActive: false,
        sizeSystems: ["AGE_YEARS"],
        filters: ["sleeve", "fastening", "packCount"],
        types: types("kids", [
          "T-shirts", "Shirts", "Tops", "Dresses", "Jeans", "Trousers", "Shorts", "Skirts",
          "Dungarees", "Co-ords", "Indian Wear", "Sweaters", "Jackets", "Activewear", "Nightwear",
        ]),
      },
    ],
  },
];

// Flattened rows ready to upsert into `categories`, parents before children.
function taxonomyRows() {
  const rows = [];
  DEPARTMENTS.forEach((dept, deptIndex) => {
    rows.push({
      slug: dept.slug, name: dept.name, parentSlug: null, sortOrder: deptIndex,
      isActive: dept.isActive, sizeSystems: [], filters: [],
    });
    dept.categories.forEach((cat, catIndex) => {
      // A category opens with its department unless it is held back itself.
      const isActive = dept.isActive && cat.isActive !== false;
      rows.push({
        slug: cat.slug, name: cat.name, parentSlug: dept.slug, sortOrder: catIndex,
        isActive, sizeSystems: cat.sizeSystems, filters: cat.filters,
      });
      cat.types.forEach((type, typeIndex) => {
        rows.push({
          slug: type.slug, name: type.name, parentSlug: cat.slug, sortOrder: typeIndex,
          isActive, sizeSystems: cat.sizeSystems, filters: cat.filters,
        });
      });
    });
  });
  return rows;
}

// Every attribute key some category filters on, and the keys that apply to a
// set of department / category / product-type slugs (aliases expanded). A
// product type uses its category's filters; a department, all of its own.
const ATTRIBUTE_FILTER_KEYS = [
  ...new Set(DEPARTMENTS.flatMap((dept) => dept.categories.flatMap((cat) => cat.filters))),
];

function attributeFiltersForSlugs(slugs, aliases = {}) {
  const wanted = new Set(slugs.flatMap((slug) => aliases[slug] ?? [slug]));
  const keys = new Set();
  for (const dept of DEPARTMENTS) {
    for (const cat of dept.categories) {
      const hit = wanted.has(dept.slug) || wanted.has(cat.slug) || cat.types.some((t) => wanted.has(t.slug));
      if (hit) cat.filters.forEach((key) => keys.add(key));
    }
  }
  return [...keys];
}

// Merchandise retired from sale (requirement "Assortment decision"). Their
// category URLs keep working and explain the change instead of 404ing.
// Accessories and Bags were reopened on 2026-12-10 (requirement §5.2): the old
// root "bags" row stays retired with its discontinued styles, so earlier orders
// keep their details, and the "bags" alias below sends shoppers to
// Accessories → Bags.
const RETIRED_CATEGORY_SLUGS = ["fragrance", "beauty", "footwear", "jewellery"];
const RETIRED_MESSAGE =
  "This range is no longer available. Your earlier orders are unaffected.";

// Shortcut slugs used by banners and menus ("Sport" opens Activewear).
const CATEGORY_ALIASES = {
  sport: ["women-activewear", "men-activewear"],
  sports: ["women-activewear", "men-activewear"],
  activewear: ["women-activewear", "men-activewear"],
  jackets: ["women-jackets", "men-jackets"],
  // Legacy /bags links (requirement §6) open Accessories → Bags.
  bags: ["accessories-bags"],
};

// Existing garments → their new product type (requirement §5.1). The merchant
// confirmed the Denim Jacket as menswear on 2026-12-02.
const LEGACY_RECLASSIFICATION = {
  "silk-midi-dress": "women-dresses",
  "velvet-skirt": "women-skirts",
  "cashmere-sweater": "men-sweaters",
  "linen-blazer": "men-blazers",
  "denim-jacket": "men-jackets",
};

// Pre-clothing root categories that are now empty. Deactivated (not retired:
// they were clothing), and their URLs open the matching new categories.
const LEGACY_ROOT_SLUGS = ["jackets"];

// ---------------------------------------------------------------------------
// Colour families (requirement §3)
// ---------------------------------------------------------------------------

const COLOR_FAMILIES = [
  { id: "black", label: "Black", hex: "#111111" },
  { id: "white", label: "White", hex: "#FFFFFF" },
  { id: "grey", label: "Grey", hex: "#8A8A8A" },
  { id: "beige", label: "Beige", hex: "#D9C7A7" },
  { id: "brown", label: "Brown", hex: "#7A4E2D" },
  { id: "blue", label: "Blue", hex: "#3B6FD4" },
  { id: "navy", label: "Navy", hex: "#1F2A44" },
  { id: "teal", label: "Teal", hex: "#1E7F80" },
  { id: "green", label: "Green", hex: "#3E8E5A" },
  { id: "olive", label: "Olive", hex: "#6B6B2F" },
  { id: "yellow", label: "Yellow", hex: "#E8C33A" },
  { id: "orange", label: "Orange", hex: "#E07A2E" },
  { id: "red", label: "Red", hex: "#C8282E" },
  { id: "maroon", label: "Maroon", hex: "#6E1F2B" },
  { id: "pink", label: "Pink", hex: "#E58DB0" },
  { id: "purple", label: "Purple", hex: "#7A4FA0" },
  { id: "peach", label: "Peach", hex: "#F4B79A" },
  { id: "gold", label: "Gold", hex: "#C9A23F" },
  { id: "silver", label: "Silver", hex: "#BFC3C7" },
  { id: "metallic", label: "Metallic", hex: "#A87B4F" },
  { id: "multicolour", label: "Multicolour", hex: null },
];
const COLOR_FAMILY_IDS = COLOR_FAMILIES.map((f) => f.id);

// Merchant shade label (lower case) → family. Family names map to themselves.
const SHADE_TO_FAMILY = {
  "jet black": "black", "noir": "black", "onyx": "black",
  "ivory": "white", "off-white": "white", "off white": "white",
  "charcoal": "grey", "graphite": "grey", "gray": "grey",
  "cream": "beige", "sand": "beige", "ecru": "beige",
  "camel": "brown", "tan": "brown", "chocolate": "brown",
  "sky blue": "blue", "indigo": "blue", "denim blue": "blue", "light blue": "blue", "royal blue": "blue",
  "midnight navy": "navy",
  "petrol teal": "teal",
  "mint": "green", "emerald": "green", "emerald green": "green", "sage": "green", "bottle green": "green", "forest green": "green",
  "army green": "olive", "olive green": "olive",
  "mustard": "yellow", "lemon": "yellow",
  "rust": "orange", "tangerine": "orange",
  // Confirmed by the merchant on 2026-12-02.
  "terracotta": "orange",
  "scarlet": "red",
  "wine": "maroon", "wine red": "maroon", "burgundy": "maroon",
  "blush": "pink", "rose": "pink", "fuchsia": "pink",
  "lavender": "purple", "lilac": "purple", "plum": "purple",
  "apricot": "peach",
  "copper": "metallic", "bronze": "metallic",
  "multi": "multicolour", "multicolor": "multicolour", "multi-colour": "multicolour",
  // Kids → Baby clothing and Women → Dresses & Sets colourways (2026-12-12).
  "soft sage": "green", "sage green": "green", "mint green": "green",
  "dusty blue": "blue", "powder blue": "blue",
  "butter yellow": "yellow", "pastel yellow": "yellow",
  "blush pink": "pink", "dusty rose": "pink",
  "oatmeal": "beige", "oatmeal beige": "beige",
  "heather grey": "grey", "heather gray": "grey",
};
for (const id of COLOR_FAMILY_IDS) SHADE_TO_FAMILY[id] = id;

// ---------------------------------------------------------------------------
// Size systems (requirement §2)
// ---------------------------------------------------------------------------

const SIZE_SYSTEMS = {
  ALPHA: { label: "Size", group: "size" },
  CHEST: { label: "Chest (in)", group: "size" },
  COLLAR: { label: "Collar (cm)", group: "size" },
  WAIST: { label: "Waist (in)", group: "waist" },
  WAIST_INSEAM: { label: "Waist / Length (in)", group: "waist" },
  DRESS_UK: { label: "UK size", group: "size" },
  DRESS_EU: { label: "EU size", group: "size" },
  BRAND_NUMERIC: { label: "Brand size", group: "size" },
  AGE_MONTHS: { label: "Age (months)", group: "age" },
  AGE_YEARS: { label: "Age (years)", group: "age" },
  ONE_SIZE: { label: "One Size", group: "size" },
  LENGTH: { label: "Length", group: "size" },
};
const SIZE_SYSTEM_IDS = Object.keys(SIZE_SYSTEMS);

const ALPHA_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "6XL", "7XL", "8XL"];
// Only for ordering: the label the supplier used is always kept as-is.
const ALPHA_EQUIVALENTS = { XXL: "2XL", XXXL: "3XL", XXXXL: "4XL" };

// ---------------------------------------------------------------------------
// Filter vocabularies (requirement §4)
// ---------------------------------------------------------------------------

const FABRICS = [
  "cotton", "linen", "silk", "wool", "viscose-rayon", "modal", "polyester", "nylon", "blend",
  "denim", "satin", "chiffon", "georgette", "velvet", "crepe", "jersey", "knit",
];
const PATTERNS = [
  "solid", "striped", "checked", "floral", "geometric", "graphic", "polka-dot",
  "paisley", "abstract", "colourblocked", "printed",
];
const OCCASIONS = ["everyday", "work", "party", "festive", "wedding", "sports", "lounge"];

// Curated collections gather garments across categories (requirement §1).
const NEW_ARRIVAL_DAYS = 60;
const OCCASION_COLLECTIONS = {
  festive: "festive",
  wedding: "wedding",
  "office-wear": "work",
};

// Shopper-facing price shortcuts in rupees; `max` is exclusive.
const PRICE_BUCKETS = [
  { id: "under-500", label: "Under ₹500", min: 0, max: 500 },
  { id: "500-1000", label: "₹500 to under ₹1,000", min: 500, max: 1000 },
  { id: "1000-2000", label: "₹1,000 to under ₹2,000", min: 1000, max: 2000 },
  { id: "2000-plus", label: "₹2,000+", min: 2000, max: null },
];
const DISCOUNT_THRESHOLDS = [10, 20, 30, 40, 50];

module.exports = {
  DEPARTMENTS,
  taxonomyRows,
  ATTRIBUTE_FILTER_KEYS,
  attributeFiltersForSlugs,
  RETIRED_CATEGORY_SLUGS,
  RETIRED_MESSAGE,
  CATEGORY_ALIASES,
  LEGACY_RECLASSIFICATION,
  LEGACY_ROOT_SLUGS,
  COLOR_FAMILIES,
  COLOR_FAMILY_IDS,
  SHADE_TO_FAMILY,
  SIZE_SYSTEMS,
  SIZE_SYSTEM_IDS,
  ALPHA_ORDER,
  ALPHA_EQUIVALENTS,
  FABRICS,
  PATTERNS,
  OCCASIONS,
  NEW_ARRIVAL_DAYS,
  OCCASION_COLLECTIONS,
  PRICE_BUCKETS,
  DISCOUNT_THRESHOLDS,
};
