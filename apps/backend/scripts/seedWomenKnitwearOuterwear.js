#!/usr/bin/env node

// Women → Knitwear & Outerwear: 7 products (Sweaters, Cardigans, Sweatshirts,
// Hoodies, Jackets, Coats, Blazers), 140 variants and 112 photos.
//
// Photos come from eco/images/<type>/ (git-ignored), named
// "<style-key>-<colour-slug>-<view>.png" with view front|side|back|detail,
// e.g. "women-crewneck-sweater-cream-front.png". They are uploaded to
// Cloudinary as
//   products/women-knitwear-outerwear/<style-key>/<colour-slug>-<view>-<md5:8>
// and their secure_url, public_id and asset_id are stored on products and
// product_images in front, side, back, detail order. The first colour listed
// is the product's hero image.
//
//   node scripts/seedWomenKnitwearOuterwear.js                dry run: match files, write nothing
//   node scripts/seedWomenKnitwearOuterwear.js --apply        upload to Cloudinary + seed the database
//   node scripts/seedWomenKnitwearOuterwear.js --apply --products-only
//                                                             seed records from already-uploaded images
//
// WOMEN_KNITWEAR_OUTERWEAR_DIR overrides the photo folder. Safe to re-run; see
// scripts/lib/cloudinaryCatalogueSeed.js for the guarantees.

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createCatalogueSeeder } = require("./lib/cloudinaryCatalogueSeed");

const MEDIA_DIR =
  process.env.WOMEN_KNITWEAR_OUTERWEAR_DIR || path.resolve(__dirname, "../../../images");

const ALPHA_SIZES = ["XS", "S", "M", "L", "XL"];

const STYLES = [
  {
    key: "women-crewneck-sweater",
    productSlug: "womens-crewneck-sweater",
    name: "Women's Crewneck Sweater",
    categorySlug: "women-sweaters",
    description:
      "Soft fine-gauge knit crewneck sweater in a breathable cotton-merino blend with ribbed neckline, cuffs, and hem for clean everyday layering.",
    fabric: "knit",
    fibreComposition: "80% cotton, 20% merino wool",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      fit: "regular",
      neckline: "crew",
      sleeve: "long",
      length: "regular",
      lining: "unlined",
      hood: "none",
      closure: "pullover",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Cream", "Navy", "Sage", "Burgundy"],
    skuPrefix: "ECO-WKO-CRSW",
    price: 1799,
    compareAtPrice: 3299,
  },
  {
    key: "women-button-cardigan",
    productSlug: "womens-button-cardigan",
    name: "Women's Button Cardigan",
    categorySlug: "women-cardigans",
    description:
      "Relaxed V-neck button-front cardigan in midweight ribbed cotton-wool knit with tonal buttons, dropped shoulders, and cosy front pockets.",
    fabric: "knit",
    fibreComposition: "75% cotton, 25% wool",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      fit: "relaxed",
      neckline: "v-neck",
      sleeve: "long",
      length: "regular",
      lining: "unlined",
      hood: "none",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Oatmeal Beige", "Black", "Navy", "Forest Green"],
    skuPrefix: "ECO-WKO-CRDG",
    price: 2099,
    compareAtPrice: 3799,
  },
  {
    key: "women-fleece-sweatshirt",
    productSlug: "womens-fleece-sweatshirt",
    name: "Women's Fleece Sweatshirt",
    categorySlug: "women-sweatshirts",
    description:
      "Brushed-back cotton fleece crewneck sweatshirt with a relaxed drape, classic ribbed collar and cuffs, and a soft cosy interior.",
    fabric: "cotton",
    fibreComposition: "85% cotton, 15% polyester fleece",
    patterns: ["solid"],
    occasions: ["everyday", "lounge"],
    attributes: {
      fit: "relaxed",
      neckline: "crew",
      sleeve: "long",
      length: "regular",
      lining: "fleece",
      hood: "none",
      closure: "pullover",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Heather Grey", "Navy", "Black", "Sage"],
    skuPrefix: "ECO-WKO-SWSH",
    price: 1399,
    compareAtPrice: 2599,
  },
  {
    key: "women-fleece-hoodie",
    productSlug: "womens-fleece-hoodie",
    name: "Women's Fleece Hoodie",
    categorySlug: "women-hoodies",
    description:
      "Plush cotton-blend pullover hoodie featuring a double-layered drawstring hood, kangaroo pocket, and snug ribbed cuffs and waistband.",
    fabric: "cotton",
    fibreComposition: "80% cotton, 20% polyester fleece",
    patterns: ["solid"],
    occasions: ["everyday", "lounge"],
    attributes: {
      fit: "relaxed",
      neckline: "hooded",
      sleeve: "long",
      length: "regular",
      lining: "fleece",
      hood: "drawstring",
      closure: "pullover",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Cream", "Black", "Heather Grey", "Navy"],
    skuPrefix: "ECO-WKO-HOOD",
    price: 1599,
    compareAtPrice: 2999,
  },
  {
    key: "women-bomber-jacket",
    productSlug: "womens-bomber-jacket",
    name: "Women's Bomber Jacket",
    categorySlug: "women-jackets",
    description:
      "Structured twill bomber jacket with a ribbed stand collar, full metal zip front, angled side welt pockets, and smooth quilted lining.",
    fabric: "blend",
    fibreComposition: "65% cotton, 35% nylon shell; 100% polyester lining",
    patterns: ["solid"],
    occasions: ["everyday", "party"],
    attributes: {
      fit: "regular",
      neckline: "collared",
      sleeve: "long",
      length: "hip",
      lining: "lined",
      hood: "none",
      closure: "zip",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Olive", "Black", "Navy", "Tan"],
    skuPrefix: "ECO-WKO-BMBJ",
    price: 3199,
    compareAtPrice: 5799,
  },
  {
    key: "women-wool-coat",
    productSlug: "womens-wool-coat",
    name: "Women's Wool Coat",
    categorySlug: "women-coats",
    description:
      "Tailored longline wool-blend coat with wide notch lapels, clean button-front closure, welt side pockets, and smooth satin lining.",
    fabric: "wool",
    fibreComposition: "70% wool, 30% polyester; 100% viscose lining",
    patterns: ["solid"],
    occasions: ["work", "party", "wedding"],
    attributes: {
      fit: "tailored",
      neckline: "collared",
      sleeve: "long",
      length: "below-knee",
      lining: "lined",
      hood: "none",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Camel", "Black", "Navy", "Charcoal"],
    skuPrefix: "ECO-WKO-COAT",
    price: 5299,
    compareAtPrice: 9499,
  },
  {
    key: "women-tailored-blazer",
    productSlug: "womens-tailored-blazer",
    name: "Women's Tailored Blazer",
    categorySlug: "women-blazers",
    description:
      "Crisp single-breasted tailored blazer with classic notch lapels, structured shoulders, a single-button front, flap pockets, and full lining.",
    fabric: "blend",
    fibreComposition: "68% polyester, 29% viscose, 3% elastane",
    patterns: ["solid"],
    occasions: ["work", "party"],
    attributes: {
      fit: "tailored",
      neckline: "collared",
      sleeve: "long",
      length: "hip",
      lining: "lined",
      hood: "none",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Black", "Navy", "Camel", "Charcoal"],
    skuPrefix: "ECO-WKO-BLZR",
    price: 3499,
    compareAtPrice: 6499,
  },
];

const COLOR_CODES = {
  Cream: "CRM",
  Navy: "NVY",
  Sage: "SGE",
  Burgundy: "BRG",
  "Oatmeal Beige": "OBG",
  Black: "BLK",
  "Forest Green": "FGR",
  "Heather Grey": "HGR",
  Olive: "OLV",
  Tan: "TAN",
  Camel: "CML",
  Charcoal: "CHR",
};

const seeder = createCatalogueSeeder({
  label: "Women Knitwear & Outerwear",
  mediaDir: MEDIA_DIR,
  subDirs: ["sweaters", "cardigans", "sweatshirts", "hoodies", "jackets", "coats", "blazers"],
  views: ["front", "side", "back", "detail"],
  cloudinaryFolder: "products/women-knitwear-outerwear",
  stateFile: path.resolve(__dirname, "data/women-knitwear-outerwear-cloudinary.json"),
  tag: "eco-women-knitwear-outerwear",
  categorySlugs: [
    "women",
    "women-knitwear-outerwear",
    "women-sweaters",
    "women-cardigans",
    "women-sweatshirts",
    "women-hoodies",
    "women-jackets",
    "women-coats",
    "women-blazers",
  ],
  styles: STYLES,
  colorCodes: COLOR_CODES,
});

if (require.main === module) seeder.main();

module.exports = {
  seedWomenKnitwearOuterwear: seeder.run,
  collectLocalAssets: seeder.collectLocalAssets,
  buildVariantRows: seeder.buildVariantRows,
  STYLES,
};
