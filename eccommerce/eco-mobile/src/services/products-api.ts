import { apiRequest } from './api-client';
import { formatInr } from '@/utils/currency';

// Catalogue API types. The backend owns the clothing catalogue (departments →
// categories → product types, structured sizes and colour families), so the
// app shows what it returns and never invents ratings, badges or swatches.

export interface ProductVariant {
  id: string;
  productId: string;
  sku?: string;
  title: string;
  price: string;
  compareAtPrice?: string | null;
  discountPercent?: number | null;
  stock: number;
  inStock?: boolean;
  isActive?: boolean;
  /** The supplier's size label: "M", "W32/L30", "UK 10". */
  size?: string | null;
  /** ALPHA | WAIST | WAIST_INSEAM | CHEST | ... */
  sizeSystem?: string | null;
  /** The merchant's shade: "Emerald Green". */
  colorName?: string | null;
  /** Filter family id: "green". */
  colorFamily?: string | null;
}

export interface ProductImageItem {
  id?: string;
  productId?: string;
  url: string;
  alt?: string;
  position?: number;
  /** The colourway this photo shows, when the merchant linked one. */
  colorName?: string | null;
}

export interface ProductReviewItem {
  id: string;
  rating: number;
  title?: string | null;
  comment: string;
  createdAt: string;
  updatedAt?: string;
  user?: {
    id?: string;
    fullName?: string;
    avatarUrl?: string;
  };
}

export interface ColorOption {
  name: string;
  family: string | null;
  familyLabel: string | null;
  hex: string | null;
  image: string | null;
  inStock: boolean;
}

export interface SizeGroup {
  system: string;
  label: string;
  values: { label: string; inStock: boolean }[];
}

export interface SizeChart {
  basis: 'garment' | 'body';
  unit: 'cm' | 'in';
  columns: string[];
  rows: { size: string; values: (number | string | null)[] }[];
}

export interface BackendProduct {
  id: string;
  name: string;
  slug: string;
  description?: string;
  brand?: string;
  image?: string;
  images?: (ProductImageItem | string)[];
  categoryId?: string;
  category?: { id: string; name: string; slug: string } | string;
  variants?: ProductVariant[];
  options?: { colors: ColorOption[]; sizes: SizeGroup[] };
  priceFrom?: string;
  price?: string;
  compareAtPrice?: string | null;
  isFeatured?: boolean;
  inStock?: boolean;
  publishedAt?: string;
  fabric?: string | null;
  fibreComposition?: string | null;
  careInstructions?: string | null;
  attributes?: Record<string, string | number | boolean | string[]>;
  patterns?: string[];
  occasions?: string[];
  sizeChart?: SizeChart | null;
  rating?: { average?: number | null; count?: number } | number;
  reviews?: ProductReviewItem[];
}

export interface CardProduct {
  id: string;
  slug: string;
  name: string;
  price: string;
  oldPrice?: string;
  image: string;
  images?: string[];
  /** The product type, e.g. "Polos". */
  subtitle: string;
  /** "−25%" when a variant is genuinely reduced; nothing otherwise. */
  tag?: string | null;
  /** Swatch colours of the style's colourways. */
  colors: string[];
  /** Average review rating, or '' when nobody has reviewed it yet. */
  rating: string;
  reviewsCount?: number;
  category: string;
  categorySlug: string;
  inStock: boolean;
  description?: string;
  brand?: string;
  variants?: ProductVariant[];
}

/** A department, category or product type in the browse tree. */
export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  productCount: number;
  children: CategoryNode[];
}

/** Flat category entry used by chips and menus. */
export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  productCount?: number;
}

export interface ListNotice {
  type: 'retired-category';
  slug: string;
  name: string;
  message: string;
  shopPath: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface FacetValue<T = string> {
  value: T;
  count: number;
}

export interface Facets {
  total: number;
  sizes: { system: string; label: string; group: string; values: { value: string; label: string; count: number }[] }[];
  waists: FacetValue<number>[];
  inseams: FacetValue<number>[];
  colors: { id: string; label: string; hex: string | null; count: number }[];
  price: {
    min: number | null;
    max: number | null;
    buckets: { id: string; label: string; min: number; max: number | null; count: number }[];
  };
  inStock: number;
  discounts: { min: number; count: number }[];
  brands: FacetValue[];
  fabrics: FacetValue[];
  patterns: FacetValue[];
  occasions: FacetValue[];
  notice: ListNotice | null;
}

/** Query parameters understood by GET /products and GET /products/facets. */
export type CatalogueQuery = {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  collection?: string;
  colors?: string;
  sizes?: string;
  minPrice?: number;
  maxPrice?: number;
  minDiscount?: number;
  inStock?: boolean;
  featured?: boolean;
  sort?: 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'discount_desc';
};

/** Neutral swatch for a colourway whose family the merchant hasn't set. */
const UNKNOWN_SWATCH = '#B8B8B8';
/** Multicolour has no single hex; swatches render it as a split. */
export const MULTICOLOUR_SWATCH = 'multicolour';

function categoryOf(product: BackendProduct) {
  if (typeof product.category === 'object' && product.category) {
    return { name: product.category.name, slug: product.category.slug };
  }
  const name = typeof product.category === 'string' ? product.category : '';
  return { name, slug: name.toLowerCase() };
}

export function swatchColor(option: Pick<ColorOption, 'hex' | 'family'>) {
  if (option.family === 'multicolour') return MULTICOLOUR_SWATCH;
  return option.hex ?? UNKNOWN_SWATCH;
}

export function ratingOf(product: Pick<BackendProduct, 'rating'>) {
  const rating = product.rating;
  if (typeof rating === 'object' && rating?.average) {
    return { value: rating.average.toFixed(1), count: rating.count ?? 0 };
  }
  return { value: '', count: 0 };
}

function cheapestVariant(product: BackendProduct) {
  const variants = (product.variants ?? []).filter((v) => v.isActive !== false);
  const from = product.priceFrom ? Number(product.priceFrom) : null;
  return (
    variants.find((v) => from !== null && Number(v.price) === from && v.compareAtPrice) ??
    variants.find((v) => from !== null && Number(v.price) === from) ??
    variants[0]
  );
}

export function adaptProduct(product: BackendProduct): CardProduct {
  const category = categoryOf(product);
  const cheapest = cheapestVariant(product);
  const rawPrice = product.priceFrom ?? product.price ?? cheapest?.price ?? '0';
  const price = Number(rawPrice);

  // The MRP strike-through and saving come from the same variant as the price.
  const mrp = cheapest?.compareAtPrice ? Number(cheapest.compareAtPrice) : null;
  const reduced = mrp !== null && mrp > price;
  const saving = reduced && mrp ? Math.floor(((mrp - price) / mrp) * 100) : 0;

  const images: string[] = [];
  for (const img of product.images ?? []) {
    const url = typeof img === 'string' ? img : img?.url;
    if (url && !images.includes(url)) images.push(url);
  }
  const image = product.image || images[0] || '';
  if (image && !images.includes(image)) images.unshift(image);

  const { value: rating, count: reviewsCount } = ratingOf(product);

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: formatInr(Number.isNaN(price) ? rawPrice : price),
    oldPrice: reduced && mrp ? formatInr(mrp) : undefined,
    image,
    images,
    subtitle: category.name,
    tag: saving > 0 ? `−${saving}%` : null,
    colors: (product.options?.colors ?? []).map(swatchColor).slice(0, 5),
    rating,
    reviewsCount,
    category: category.name,
    categorySlug: category.slug,
    inStock: product.inStock ?? true,
    description: product.description ?? '',
    brand: product.brand ?? 'Eco',
    variants: product.variants,
  };
}

function toQueryString(params: Record<string, unknown>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    query.append(key, String(value));
  }
  return query.toString();
}

/** The node with this slug and the path of nodes leading to it. */
export function findCategoryPath(nodes: CategoryNode[], slug: string): CategoryNode[] {
  for (const node of nodes) {
    if (node.slug === slug) return [node];
    const below = findCategoryPath(node.children, slug);
    if (below.length) return [node, ...below];
  }
  return [];
}

export const productsApi = {
  async list(params: CatalogueQuery = {}): Promise<{
    success: boolean;
    items: CardProduct[];
    pagination?: Pagination;
    notice?: ListNotice | null;
  }> {
    const data = await apiRequest<{
      success?: boolean;
      items?: BackendProduct[];
      pagination?: Pagination;
      notice?: ListNotice | null;
    }>(`/products?${toQueryString(params)}`);
    return {
      success: data.success ?? true,
      items: (data.items ?? []).map(adaptProduct),
      pagination: data.pagination,
      notice: data.notice ?? null,
    };
  },

  async listNewest(limit: number = 8): Promise<CardProduct[]> {
    const res = await this.list({ sort: 'newest', limit });
    return res.items;
  },

  /** Filter options and counts for the same query as list(). */
  async facets(params: CatalogueQuery = {}): Promise<Facets> {
    const { page: _page, limit: _limit, sort: _sort, ...rest } = params;
    const json = await apiRequest<{ success: boolean; data: Facets }>(`/products/facets?${toQueryString(rest)}`);
    return json.data;
  },

  async getBySlug(slugOrId: string): Promise<{ success: boolean; data: BackendProduct }> {
    return apiRequest<{ success: boolean; data: BackendProduct }>(`/products/${encodeURIComponent(slugOrId)}`);
  },

  /** Departments → categories → product types, only nodes with stock. */
  async listCategoryTree(): Promise<CategoryNode[]> {
    const json = await apiRequest<{ success: boolean; data: CategoryNode[] }>('/products/categories');
    const clean = (nodes: CategoryNode[]): CategoryNode[] =>
      (nodes ?? []).map((node) => ({
        id: node.id,
        name: node.name,
        slug: node.slug,
        productCount: node.productCount ?? 0,
        children: clean(node.children ?? []),
      }));
    return clean(json.data);
  },

  /** The departments as flat chips, preceded by "All". */
  async listCategories(): Promise<CategoryItem[]> {
    const tree = await this.listCategoryTree();
    return [
      { id: 'all', name: 'All', slug: 'all' },
      ...tree.map(({ id, name, slug, productCount }) => ({ id, name, slug, productCount })),
    ];
  },
};

export default productsApi;
