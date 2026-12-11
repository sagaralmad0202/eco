const asyncHandler = require("../utils/asyncHandler");
const productService = require("../services/product.service");

// listProducts already returns { items, pagination, notice }, so spread it
// rather than nesting under data — the frontend reads pagination as a sibling
// of items.
const listProducts = asyncHandler(async (req, res) => {
  const result = await productService.listProducts(req.validatedQuery || req.query);
  res.json({ success: true, ...result });
});

const listFacets = asyncHandler(async (req, res) => {
  const facets = await productService.listFacets(req.validatedQuery || req.query);
  res.json({ success: true, data: facets });
});

// Suggestions are the same for every shopper, so browsers (and any CDN) may
// reuse one for 30 seconds: retyping a word costs no request at all.
const listSuggestions = asyncHandler(async (req, res) => {
  const suggestions = await productService.suggestProducts(req.validatedQuery || req.query);
  res.set("Cache-Control", "public, max-age=30");
  res.json({ success: true, data: suggestions });
});

const listCategories = asyncHandler(async (req, res) => {
  const categories = await productService.listCategories();
  res.json({ success: true, data: categories });
});

const getCategory = asyncHandler(async (req, res) => {
  const category = await productService.getCategory(req.params.slug);
  res.json({ success: true, data: category });
});

const getProductBySlug = asyncHandler(async (req, res) => {
  const product = await productService.getProductBySlug(req.params.slug);
  res.json({ success: true, data: product });
});

const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct(req.body);
  res.status(201).json({ success: true, data: product });
});

module.exports = {
  listProducts,
  listFacets,
  listSuggestions,
  listCategories,
  getCategory,
  getProductBySlug,
  createProduct,
};
