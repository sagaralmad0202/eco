#!/usr/bin/env node

// Women → Activewear: 5 products (Sports Tops, Workout Tights, Track Pants,
// Sports Shorts, Tracksuits), 100 variants and 80 photos.
//
// Photos come from eco/images/<type>/ (git-ignored), named
// "<style-key>-<colour-slug>-<view>.png" with view front|side|back|detail,
// e.g. "women-sports-top-black-front.png". They are uploaded to Cloudinary as
//   products/women-activewear/<style-key>/<colour-slug>-<view>-<md5:8>
// and their secure_url, public_id and asset_id are stored on products and
// product_images in front, side, back, detail order. The first colour listed
// is the product's hero image.
//
//   node scripts/seedWomenActivewear.js                dry run: match files, write nothing
//   node scripts/seedWomenActivewear.js --apply        upload to Cloudinary + seed the database
//   node scripts/seedWomenActivewear.js --apply --products-only
//                                                      seed records from already-uploaded images
//
// WOMEN_ACTIVEWEAR_DIR overrides the photo folder. Safe to re-run; see
// scripts/lib/cloudinaryCatalogueSeed.js for the guarantees.

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createCatalogueSeeder } = require("./lib/cloudinaryCatalogueSeed");

const MEDIA_DIR =
  process.env.WOMEN_ACTIVEWEAR_DIR || path.resolve(__dirname, "../../../images");

const ALPHA_SIZES = ["XS", "S", "M", "L", "XL"];

const STYLES = [
  {
    key: "women-sports-top",
    productSlug: "womens-performance-sports-top",
    name: "Women's Performance Sports Top",
    categorySlug: "women-sports-tops",
    description:
      "Lightweight moisture-wicking short-sleeve sports top in smooth four-way stretch performance jersey with raglan sleeves and chafe-free flatlock seams.",
    fabric: "polyester",
    fibreComposition: "88% recycled polyester, 12% elastane",
    patterns: ["solid"],
    occasions: ["sports", "everyday"],
    attributes: {
      activity: "training",
      fit: "regular",
      stretch: "four-way-stretch",
      length: "regular",
      features: ["moisture-wicking", "breathable", "quick-dry"],
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Black", "Navy", "White", "Sage"],
    skuPrefix: "ECO-WAC-STPP",
    price: 999,
    compareAtPrice: 1899,
  },
  {
    key: "women-workout-tights",
    productSlug: "womens-high-waist-workout-tights",
    name: "Women's High-Waist Workout Tights",
    categorySlug: "women-workout-tights",
    description:
      "High-rise sculpted workout tights in smooth squat-proof performance knit with a supportive wide waistband and deep drop-in side pockets.",
    fabric: "nylon",
    fibreComposition: "78% nylon, 22% elastane",
    patterns: ["solid"],
    occasions: ["sports", "everyday"],
    attributes: {
      activity: "yoga",
      fit: "fitted",
      stretch: "four-way-stretch",
      length: "full",
      features: ["moisture-wicking", "side-pockets", "squat-proof"],
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Black", "Navy", "Charcoal", "Olive"],
    skuPrefix: "ECO-WAC-WTGT",
    price: 1499,
    compareAtPrice: 2799,
  },
  {
    key: "women-track-pants",
    productSlug: "womens-athletic-track-pants",
    name: "Women's Athletic Track Pants",
    categorySlug: "women-track-pants",
    description:
      "Tapered athletic track pants in soft breathable cotton-blend knit featuring an elastic drawstring waistband, angled side pockets, and ribbed ankle cuffs.",
    fabric: "cotton",
    fibreComposition: "75% cotton, 20% polyester, 5% elastane",
    patterns: ["solid"],
    occasions: ["sports", "lounge", "everyday"],
    attributes: {
      activity: "running",
      fit: "relaxed",
      stretch: "comfort-stretch",
      length: "full",
      features: ["drawstring-waist", "side-pockets", "breathable"],
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Black", "Navy", "Heather Grey", "Olive"],
    skuPrefix: "ECO-WAC-TRKP",
    price: 1399,
    compareAtPrice: 2599,
  },
  {
    key: "women-sports-shorts",
    productSlug: "womens-athletic-sports-shorts",
    name: "Women's Athletic Sports Shorts",
    categorySlug: "women-sports-shorts",
    description:
      "Quick-dry athletic running shorts with an elastic drawstring waistband, breathable lightweight stretch fabric, and convenient side pockets.",
    fabric: "polyester",
    fibreComposition: "86% polyester, 14% elastane",
    patterns: ["solid"],
    occasions: ["sports", "everyday"],
    attributes: {
      activity: "running",
      fit: "regular",
      stretch: "four-way-stretch",
      length: "above-knee",
      features: ["moisture-wicking", "quick-dry", "side-pockets"],
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Black", "Navy", "Heather Grey", "Olive"],
    skuPrefix: "ECO-WAC-SHRT",
    price: 1099,
    compareAtPrice: 1999,
  },
  {
    key: "women-tracksuit",
    productSlug: "womens-athletic-tracksuit",
    name: "Women's Athletic Tracksuit",
    categorySlug: "women-tracksuits",
    description:
      "Coordinated two-piece athletic tracksuit with a full-zip stand-collar jacket and matching tapered track pants in breathable double-knit performance jersey.",
    fabric: "polyester",
    fibreComposition: "90% polyester, 10% elastane",
    patterns: ["solid"],
    occasions: ["sports", "everyday"],
    attributes: {
      activity: "training",
      fit: "regular",
      stretch: "comfort-stretch",
      length: "full",
      features: ["zip-front", "side-pockets", "breathable"],
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Navy", "Black", "Burgundy", "Forest Green"],
    skuPrefix: "ECO-WAC-TRKS",
    price: 2799,
    compareAtPrice: 4999,
  },
];

const COLOR_CODES = {
  Black: "BLK",
  Navy: "NVY",
  White: "WHT",
  Sage: "SGE",
  Charcoal: "CHR",
  Olive: "OLV",
  "Heather Grey": "HGR",
  Burgundy: "BRG",
  "Forest Green": "FGR",
};

const seeder = createCatalogueSeeder({
  label: "Women Activewear",
  mediaDir: MEDIA_DIR,
  subDirs: [
    "sports-tops",
    "women-sports-tops-16-images",
    "workout-tights",
    "track-pants",
    "sports-shorts",
    "tracksuits",
  ],
  views: ["front", "side", "back", "detail"],
  cloudinaryFolder: "products/women-activewear",
  stateFile: path.resolve(__dirname, "data/women-activewear-cloudinary.json"),
  tag: "eco-women-activewear",
  categorySlugs: [
    "women",
    "women-activewear",
    "women-sports-tops",
    "women-workout-tights",
    "women-track-pants",
    "women-sports-shorts",
    "women-tracksuits",
  ],
  styles: STYLES,
  colorCodes: COLOR_CODES,
});

if (require.main === module) seeder.main();

module.exports = {
  seedWomenActivewear: seeder.run,
  collectLocalAssets: seeder.collectLocalAssets,
  buildVariantRows: seeder.buildVariantRows,
  STYLES,
};
