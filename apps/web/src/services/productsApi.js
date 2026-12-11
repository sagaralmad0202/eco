import api from "./api";

export const productsApi = {
  /**
   * List catalogue products.
   *
   * Note the response shape: `items` and `pagination` are SIBLINGS of
   * `success`, not nested under `data` like every other endpoint. That is
   * deliberate on the backend, so callers here read `response.data.items`.
   *
   * @param {Object} [params] - page, limit (max 50), search, category
   *   (department, category or product type slug; comma-separated for
   *   several), collection, colors, sizes ("ALPHA:M"), minPrice, maxPrice,
   *   minDiscount, inStock, featured, sort ("relevance" | "newest" |
   *   "price_asc" | "price_desc" | "discount_desc")
   * @returns {Promise<{success: boolean, items: Array, pagination: Object,
   *   notice: Object|null}>} `notice` is set when the category was retired.
   */
  async list(params = {}) {
    const response = await api.get("/products", { params });
    return response.data;
  },

  /**
   * The home page's curated rail. Returns an empty list until products are
   * flagged `isFeatured` in the database — an empty rail here means nothing is
   * featured yet, not that the request failed.
   */
  async listFeatured({ limit = 8, ...rest } = {}) {
    return productsApi.list({ featured: true, limit, ...rest });
  },

  /**
   * Newest arrivals. Used by the rails that should not repeat whatever the
   * featured rail is already showing.
   */
  async listNewest({ limit = 12, ...rest } = {}) {
    return productsApi.list({ sort: "newest", limit, ...rest });
  },

  /**
   * Full product detail: every image, every active variant, the ten most
   * recent reviews and an aggregate rating.
   *
   * The list endpoint returns only one image and no rating, so quick view and
   * the gallery need this call rather than reusing a list row.
   *
   * @param {string} slug
   * @returns {Promise<{success: boolean, data: Object}>}
   */
  async getBySlug(slug) {
    const response = await api.get(`/products/${slug}`);
    return response.data;
  },

  /**
   * Search-box typeahead: up to `limit` products in the order the shop lists
   * them for `q`, the categories whose names match, and the shop's `total`.
   * Pass an AbortSignal so a newer keystroke can cancel this request.
   *
   * @returns {Promise<{query: string, total: number, products: Array<{id, name,
   *   slug, image, category, price}>, categories: Array<{slug, name, path,
   *   productCount}>}>}
   */
  async suggestions(q, { limit = 6, signal } = {}) {
    const response = await api.get("/products/suggestions", { params: { q, limit }, signal });
    return response.data.data;
  },

  /**
   * Filter options and counts for the same query as list(). Each facet is
   * counted without its own filter, so picking "M" still shows how many
   * styles come in "L".
   */
  async facets(params = {}) {
    // eslint-disable-next-line no-unused-vars
    const { page, limit, sort, ...rest } = params;
    const response = await api.get("/products/facets", { params: rest });
    return response.data.data;
  },

  /**
   * Departments -> categories -> product types, with `productCount` on every
   * node. Only nodes with something to sell are returned. A parent's count
   * already includes its children's, so do not sum them again.
   */
  async listCategories(config = {}) {
    const response = await api.get("/products/categories", config);
    return response.data;
  },

  /**
   * One category by slug. An old slug that now points elsewhere comes back as
   * `{ status: "alias", categories: [...] }` (e.g. "bags" → Accessories →
   * Bags); a retired range as `{ status: "retired", message }`.
   */
  async getCategory(slug, config = {}) {
    const response = await api.get(`/products/categories/${encodeURIComponent(slug)}`, config);
    return response.data;
  },
};

export default productsApi;
