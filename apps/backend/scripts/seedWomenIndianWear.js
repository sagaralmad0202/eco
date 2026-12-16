#!/usr/bin/env node

// Women → Indian Wear: 10 products (Kurtas & Kurtis, Kurta Sets, Suit Sets,
// Sarees, Saree Blouses, Lehenga Sets, Salwars, Churidars, Dupattas, Dress
// Materials), 180 variants and 160 photos.
//
// Photos come from the staging folder eco/WomenIndianWear/ (git-ignored),
// named "<style-key>-<colour-slug>-<view>.png" with view front|back|side|detail,
// e.g. "kanjeevaram-silk-saree-royal-blue-front.png". They are uploaded to
// Cloudinary as
//   products/women-indian-wear/<style-key>/<colour-slug>-<view>-<md5:8>
// and their secure_url, public_id and asset_id are stored on products and
// product_images. The first colour listed is the product's hero image.
//
//   node scripts/seedWomenIndianWear.js                    dry run: match files, write nothing
//   node scripts/seedWomenIndianWear.js --apply            upload to Cloudinary + seed the database
//   node scripts/seedWomenIndianWear.js --apply --products-only
//                                                         seed records from already-uploaded images
//
// WOMEN_INDIAN_WEAR_DIR overrides the photo folder. Safe to re-run; see
// scripts/lib/cloudinaryCatalogueSeed.js for the guarantees.

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createCatalogueSeeder } = require("./lib/cloudinaryCatalogueSeed");

const MEDIA_DIR = process.env.WOMEN_INDIAN_WEAR_DIR || path.resolve(__dirname, "../../../WomenIndianWear");

const ALPHA_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

const STYLES = [
  {
    key: "embroidered-cotton-kurta",
    productSlug: "womens-embroidered-cotton-kurta",
    name: "Women's Embroidered Cotton Kurta",
    categorySlug: "women-kurtas-and-kurtis",
    description:
      "Breathable straight-cut kurta in pure cotton featuring delicate tonal thread embroidery around the notched round neckline, three-quarter sleeves, and side slits.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["solid"],
    occasions: ["everyday", "work", "festive"],
    attributes: {
      kurtaShape: "straight",
      length: "calf",
      sleeve: "three-quarter",
      neckline: "round",
      work: "embroidered",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Ivory", "Teal", "Mustard", "Maroon"],
    skuPrefix: "ECO-WIW-ECKT",
    price: 1299,
    compareAtPrice: 2499,
  },
  {
    key: "printed-kurta-palazzo-set",
    productSlug: "womens-printed-kurta-palazzo-set",
    name: "Women's Printed Kurta-Palazzo Set",
    categorySlug: "women-kurta-sets",
    description:
      "Two-piece everyday ethnic set pairing a botanical-printed straight cotton kurta with three-quarter sleeves and matching wide-leg palazzo trousers.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["printed", "floral"],
    occasions: ["everyday", "work", "festive"],
    attributes: {
      kurtaShape: "straight",
      length: "calf",
      sleeve: "three-quarter",
      neckline: "v-neck",
      work: "printed",
      setContents: "kurta-palazzo",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Sage", "Blush", "Navy", "Cream"],
    skuPrefix: "ECO-WIW-KPST",
    price: 1999,
    compareAtPrice: 3699,
  },
  {
    key: "chanderi-anarkali-suit-set",
    productSlug: "womens-chanderi-anarkali-suit-set",
    name: "Women's Chanderi Anarkali Suit Set",
    categorySlug: "women-suit-sets",
    description:
      "Three-piece festive ensemble featuring a flared Chanderi silk-blend Anarkali kurta with zari yoke detailing, matching churidar, and sheer embroidered dupatta.",
    fabric: "silk",
    fibreComposition: "60% silk, 40% cotton (Chanderi blend)",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: {
      kurtaShape: "anarkali",
      length: "ankle",
      sleeve: "three-quarter",
      neckline: "round",
      work: "zari-embroidered",
      setContents: "kurta-bottom-dupatta",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Wine", "Emerald", "Peach", "Ivory"],
    skuPrefix: "ECO-WIW-CASS",
    price: 3299,
    compareAtPrice: 5999,
  },
  {
    key: "kanjeevaram-silk-saree",
    productSlug: "womens-kanjeevaram-silk-saree",
    name: "Women's Kanjeevaram Silk Saree",
    categorySlug: "women-sarees",
    description:
      "Traditional Kanjeevaram woven silk saree enriched with intricate gold zari temple borders, a rich woven pallu, and an unstitched matching blouse piece.",
    fabric: "silk",
    fibreComposition: "100% silk",
    patterns: ["geometric"],
    occasions: ["wedding", "festive"],
    attributes: {
      length: "full",
      work: "zari-woven",
      drape: "traditional",
      blousePiece: "included",
    },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Maroon", "Gold", "Teal", "Royal Blue"],
    skuPrefix: "ECO-WIW-KSRS",
    price: 4999,
    compareAtPrice: 8999,
  },
  {
    key: "embroidered-silk-blouse",
    productSlug: "womens-embroidered-silk-saree-blouse",
    name: "Women's Embroidered Silk Saree Blouse",
    categorySlug: "women-saree-blouses",
    description:
      "Tailored festive saree blouse in lustrous mulberry silk blend featuring delicate zari and thread embroidery along the neckline, short sleeves, and back hook closure.",
    fabric: "silk",
    fibreComposition: "80% silk, 20% polyester",
    patterns: ["solid"],
    occasions: ["wedding", "festive", "party"],
    attributes: {
      length: "cropped",
      sleeve: "short",
      neckline: "sweetheart",
      work: "embroidered",
      stitching: "stitched",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Gold", "Maroon", "Black", "Emerald"],
    skuPrefix: "ECO-WIW-ESBL",
    price: 1499,
    compareAtPrice: 2799,
  },
  {
    key: "festive-georgette-lehenga-set",
    productSlug: "womens-festive-georgette-lehenga-set",
    name: "Women's Festive Georgette Lehenga Set",
    categorySlug: "women-lehenga-sets",
    description:
      "Three-piece celebration lehenga set crafted from flowing georgette with sequin and thread embroidery, paired with a fitted choli blouse and bordered net dupatta.",
    fabric: "georgette",
    fibreComposition: "100% georgette with crepe lining",
    patterns: ["floral"],
    occasions: ["wedding", "festive", "party"],
    attributes: {
      length: "ankle",
      sleeve: "short",
      neckline: "v-neck",
      work: "sequined-embroidered",
      setContents: "lehenga-choli-dupatta",
      stitching: "semi-stitched",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Pink", "Wine", "Mint", "Mustard"],
    skuPrefix: "ECO-WIW-FGLS",
    price: 5499,
    compareAtPrice: 9999,
  },
  {
    key: "cotton-patiala-salwar",
    productSlug: "womens-cotton-patiala-salwar",
    name: "Women's Cotton Patiala Salwar",
    categorySlug: "women-salwars",
    description:
      "Voluminous pleated Patiala salwar in breathable 100% cotton with a comfortable drawstring waist and crisp tapered ankle cuffs for effortless pairing with kurtis.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["solid"],
    occasions: ["everyday", "work", "festive"],
    attributes: {
      length: "full",
      work: "solid",
      stitching: "stitched",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Black", "White", "Maroon", "Navy"],
    skuPrefix: "ECO-WIW-CPSW",
    price: 799,
    compareAtPrice: 1499,
  },
  {
    key: "stretch-cotton-churidar",
    productSlug: "womens-stretch-cotton-churidar",
    name: "Women's Stretch Cotton Churidar",
    categorySlug: "women-churidars",
    description:
      "Tailored slim-fit churidar in soft cotton-elastane jersey with an elasticated drawstring waistband and classic gathered ankle cuffs.",
    fabric: "cotton",
    fibreComposition: "95% cotton, 5% elastane",
    patterns: ["solid"],
    occasions: ["everyday", "work", "festive"],
    attributes: {
      length: "full",
      work: "solid",
      stitching: "stitched",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Ivory", "Black", "Beige", "Maroon"],
    skuPrefix: "ECO-WIW-SCCH",
    price: 699,
    compareAtPrice: 1299,
  },
  {
    key: "banarasi-silk-dupatta",
    productSlug: "womens-banarasi-silk-dupatta",
    name: "Women's Banarasi Silk Dupatta",
    categorySlug: "women-dupattas",
    description:
      "Lustrous Banarasi woven silk dupatta decorated with traditional floral zari motifs, a richly woven border, and delicate tassel-finished edges.",
    fabric: "silk",
    fibreComposition: "100% silk",
    patterns: ["floral", "paisley"],
    occasions: ["wedding", "festive"],
    attributes: {
      length: "full",
      work: "zari-woven",
      drape: "traditional",
    },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Red", "Gold", "Pink", "Teal"],
    skuPrefix: "ECO-WIW-BSDP",
    price: 1599,
    compareAtPrice: 2999,
  },
  {
    key: "unstitched-cotton-suit-material",
    productSlug: "womens-unstitched-cotton-suit-material",
    name: "Women's Unstitched Cotton Suit Material",
    categorySlug: "women-dress-materials",
    description:
      "Three-piece unstitched pure cotton dress material set comprising an embroidered kurta fabric length, solid bottom fabric, and matching printed cotton dupatta.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["printed", "floral"],
    occasions: ["everyday", "work", "festive"],
    attributes: {
      work: "embroidered-printed",
      setContents: "kurta-bottom-dupatta",
      stitching: "unstitched",
    },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Powder Blue", "Peach", "Sage", "Cream"],
    skuPrefix: "ECO-WIW-UCSM",
    price: 1499,
    compareAtPrice: 2799,
  },
];

const COLOR_CODES = {
  Ivory: "IVR",
  Teal: "TEL",
  Mustard: "MST",
  Maroon: "MRN",
  Sage: "SGE",
  Blush: "BLS",
  Navy: "NVY",
  Cream: "CRM",
  Wine: "WIN",
  Emerald: "EMR",
  Peach: "PCH",
  Gold: "GLD",
  "Royal Blue": "RBL",
  Black: "BLK",
  Mint: "MNT",
  Pink: "PNK",
  White: "WHT",
  Beige: "BGE",
  Red: "RED",
  "Powder Blue": "PBL",
};

const seeder = createCatalogueSeeder({
  label: "Women Indian Wear",
  mediaDir: MEDIA_DIR,
  cloudinaryFolder: "products/women-indian-wear",
  stateFile: path.resolve(__dirname, "data/women-indian-wear-cloudinary.json"),
  tag: "eco-women-indian-wear",
  categorySlugs: [
    "women",
    "women-indian-wear",
    "women-kurtas-and-kurtis",
    "women-kurta-sets",
    "women-suit-sets",
    "women-sarees",
    "women-saree-blouses",
    "women-lehenga-sets",
    "women-salwars",
    "women-churidars",
    "women-dupattas",
    "women-dress-materials",
  ],
  styles: STYLES,
  colorCodes: COLOR_CODES,
});

if (require.main === module) seeder.main();

module.exports = {
  seedWomenIndianWear: seeder.run,
  collectLocalAssets: seeder.collectLocalAssets,
  buildVariantRows: seeder.buildVariantRows,
  STYLES,
};
