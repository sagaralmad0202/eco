import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useLocalSearchParams, useRouter, useScrollToTop } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ActionSheet, Toast } from '@ant-design/react-native';

import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import {
  findCategoryPath,
  productsApi,
  type CardProduct,
  type CatalogueQuery,
  type CategoryNode,
  type Facets,
  type ListNotice,
} from '@/services/products-api';
import { FilterSheet } from '@/components/shop/filter-sheet';
import { appliedChips, EMPTY_SELECTION, selectionCount, selectionQuery, type FilterSelection } from '@/components/shop/filters';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { wishlistApi } from '@/services/wishlist-api';
import { FadeImage } from '@/components/ui/fade-image';
import { prefetchProductImage } from '@/utils/sized-image';
import { Reveal, staggerDelay } from '@/components/ui/motion';
import { Touchable } from '@/components/ui/touchable';
import { EditorialHeader } from '@/components/home/editorial/editorial-header';
import { EditorialFooter } from '@/components/home/editorial/editorial-footer';
import { EditorialMenu } from '@/components/home/editorial/editorial-menu';
import { EditorialProductCard } from '@/components/home/editorial/editorial-product-card';
import { headingFace, MAX_CONTENT_WIDTH, useEditorialLayout } from '@/components/home/editorial/primitives';
import { haptics, useAppTheme } from '@/theme';

/**
 * Shop in the HiFashion kit's category style (Figma 969:9556): the kit header, "COUNT LABEL"
 * with a sort pill, a view switch and a filter button, removable chips for what is applied,
 * full-width product photos (or a two-column grid), numbered pages and the kit footer.
 * Search, filters, sort, the wishlist hearts and `/shop?category=…` links are eco's own.
 */

/** Shown while a product photo loads or when it fails. */
const PLACEHOLDER = require('@/assets/images/p1.webp');
const PAGE_SIZE = 20;

// Sorted by the server across the whole result, before paging.
const SORTS = [
  { key: 'newest', label: 'Newest', short: 'New' },
  { key: 'price_asc', label: 'Price: low to high', short: 'Price ↑' },
  { key: 'price_desc', label: 'Price: high to low', short: 'Price ↓' },
] as const;
const RELEVANCE = { key: 'relevance', label: 'Best match', short: 'Best match' } as const;
type SortKey = (typeof SORTS)[number]['key'] | typeof RELEVANCE.key;
type ViewMode = 'full' | 'grid' | 'list';
/** The view button cycles large photos → grid → list (Figma 969:9556 and 969:9365); its icon names the next view. */
const NEXT_VIEW: Record<ViewMode, { next: ViewMode; icon: 'grid-outline' | 'list-outline' | 'tablet-portrait-outline'; label: string }> = {
  full: { next: 'grid', icon: 'grid-outline', label: 'Showing large photos. Show a grid' },
  grid: { next: 'list', icon: 'list-outline', label: 'Showing a grid. Show a list' },
  list: { next: 'full', icon: 'tablet-portrait-outline', label: 'Showing a list. Show large photos' },
};

/** A product's sizes in the order its variants list them, once each. */
function sizesOf(product: CardProduct) {
  const seen = new Set<string>();
  for (const variant of product.variants ?? []) {
    if (variant.isActive === false || !variant.size) continue;
    seen.add(variant.size);
  }
  return [...seen];
}

/** The page numbers to show: up to five around the current page. */
function pageWindow(page: number, totalPages: number) {
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function Heart({ saved, name, onPress, size }: { saved: boolean; name: string; onPress: () => void; size: number }) {
  const { colors } = useAppTheme();
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={`${saved ? 'Remove' : 'Save'} ${name} ${saved ? 'from' : 'to'} wishlist`}
      activeOpacity={0.6}
      onPress={onPress}
      style={styles.heart}
    >
      <Ionicons name={saved ? 'heart' : 'heart-outline'} size={size} color={colors.editorial.accent} />
    </Touchable>
  );
}

/** The kit's full-width card: 3:4 photo with the heart in its corner, then label, name and price. */
function FullProductCard({ product, width, saved, onSave, onOpen }: {
  product: CardProduct;
  width: number;
  saved: boolean;
  onSave: () => void;
  onOpen: () => void;
}) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [product.image]);
  const source: ImageSourcePropType = !product.image || failed ? PLACEHOLDER : { uri: product.image };
  const photoHeight = Math.round((width * 4) / 3);
  const label = [product.name, product.price, product.oldPrice ? `was ${product.oldPrice}` : null, product.inStock ? null : 'out of stock']
    .filter(Boolean)
    .join(', ');

  return (
    <View style={{ width, marginBottom: s(28) }}>
      <Touchable accessibilityRole="button" accessibilityLabel={label} activeOpacity={0.9} onPress={onOpen}>
        <View style={{ width, height: photoHeight, backgroundColor: colors.editorial.band }}>
          <FadeImage source={source} style={StyleSheet.absoluteFill} resizeMode="cover" displayWidth={width} recyclingKey={product.id} onError={() => setFailed(true)} />
          {product.tag ? (
            <View style={[styles.tag, { backgroundColor: colors.editorial.page, top: s(10), left: s(10) }]}>
              <Text style={[headingFace, { color: colors.editorial.ink, fontSize: fs(11), letterSpacing: 0.6 }]}>{product.tag}</Text>
            </View>
          ) : null}
          {!product.inStock ? (
            <View style={[styles.tag, { backgroundColor: colors.editorial.page, top: s(10), right: s(10) }]}>
              <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(11), letterSpacing: 0.6 }]}>SOLD OUT</Text>
            </View>
          ) : null}
        </View>
        <View style={{ marginTop: s(10), gap: s(4) }}>
          {product.subtitle ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.ink, fontSize: fs(16), letterSpacing: fs(16) * 0.2 }]}>
              {product.subtitle.toUpperCase()}
            </Text>
          ) : null}
          <View style={[styles.row, { justifyContent: 'space-between', gap: s(12) }]}>
            <Text numberOfLines={2} maxFontSizeMultiplier={1.5} style={[headingFace, styles.flex, { color: colors.editorial.body, fontSize: fs(14), lineHeight: fs(14) * 1.5 }]}>
              {product.name}
            </Text>
            <View style={styles.prices}>
              <Text style={[headingFace, { color: colors.editorial.price, fontSize: fs(15) }]}>{product.price}</Text>
              {product.oldPrice ? (
                <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12), textDecorationLine: 'line-through' }]}>{product.oldPrice}</Text>
              ) : null}
            </View>
          </View>
        </View>
      </Touchable>
      <View style={[styles.heartSpot, { top: photoHeight - 48 - s(2), right: s(2) }]}>
        <Heart saved={saved} name={product.name} onPress={onSave} size={Math.max(20, s(20))} />
      </View>
    </View>
  );
}

/** The kit's list row (Figma 969:9365): photo on the left; label, name, price, rating and sizes beside it; the heart on the right. */
function ListProductCard({ product, width, saved, onSave, onOpen }: {
  product: CardProduct;
  width: number;
  saved: boolean;
  onSave: () => void;
  onOpen: () => void;
}) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [product.image]);
  const source: ImageSourcePropType = !product.image || failed ? PLACEHOLDER : { uri: product.image };
  const photoWidth = Math.round(Math.min(width * 0.3, 150));
  const photoHeight = Math.round((photoWidth * 4) / 3);
  const sizes = sizesOf(product).slice(0, 5);
  const label = [product.name, product.price, product.oldPrice ? `was ${product.oldPrice}` : null, product.inStock ? null : 'out of stock']
    .filter(Boolean)
    .join(', ');
  const circle = Math.max(22, s(22));

  return (
    <View style={{ width, marginBottom: s(16) }}>
      <Touchable accessibilityRole="button" accessibilityLabel={label} activeOpacity={0.9} onPress={onOpen} style={[styles.row, { alignItems: 'stretch', gap: s(14) }]}>
        <View style={{ width: photoWidth, height: photoHeight, backgroundColor: colors.editorial.band }}>
          <FadeImage source={source} style={StyleSheet.absoluteFill} resizeMode="cover" displayWidth={photoWidth} recyclingKey={product.id} onError={() => setFailed(true)} />
          {!product.inStock ? (
            <View style={[styles.tag, { backgroundColor: colors.editorial.page, top: s(6), left: s(6) }]}>
              <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(10), letterSpacing: 0.6 }]}>SOLD OUT</Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.flex, { paddingTop: s(4), gap: s(4) }]}>
          {product.subtitle ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.ink, fontSize: fs(14), letterSpacing: fs(14) * 0.2 }]}>
              {product.subtitle.toUpperCase()}
            </Text>
          ) : null}
          <Text numberOfLines={2} maxFontSizeMultiplier={1.5} style={[headingFace, { color: colors.editorial.body, fontSize: fs(13), lineHeight: fs(13) * 1.45 }]}>
            {product.name}
          </Text>
          <Text style={[headingFace, { color: colors.editorial.price, fontSize: fs(14) }]}>{product.price}</Text>
          {product.rating ? (
            <View style={[styles.row, { gap: s(4), marginTop: s(6) }]}>
              <Ionicons name="star" size={12} color={colors.editorial.accent} />
              <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12) }]}>{product.rating} Ratings</Text>
            </View>
          ) : null}
          {sizes.length ? (
            <View style={[styles.row, { gap: s(5), marginTop: s(8), paddingRight: 44 }]}>
              <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12), marginRight: s(2) }]}>Size</Text>
              {sizes.map((size) => (
                <View key={size} style={[styles.sizeDot, { minWidth: circle, height: circle, borderRadius: circle / 2, borderColor: colors.editorial.rule }]}>
                  <Text maxFontSizeMultiplier={1.2} style={[headingFace, { color: colors.editorial.muted, fontSize: fs(10) }]}>{size}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Touchable>
      <View style={[styles.heartSpot, { right: -s(10), bottom: -s(6) }]}>
        <Heart saved={saved} name={product.name} onPress={onSave} size={Math.max(18, s(18))} />
      </View>
    </View>
  );
}

/** The kit's numbered pages: squares, the current one dark, then › (and ‹ after page 1). */
function PageNumbers({ page, totalPages, busy, onGo }: { page: number; totalPages: number; busy: boolean; onGo: (page: number) => void }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  if (totalPages <= 1) return null;
  const box = Math.max(32, s(30));
  const arrow = (dir: 'back' | 'forward', target: number) => (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={dir === 'back' ? 'Previous page' : 'Next page'}
      disabled={busy}
      activeOpacity={0.6}
      onPress={() => onGo(target)}
      style={[styles.pageBox, { width: 44, height: 44 }]}
    >
      <Ionicons name={dir === 'back' ? 'chevron-back' : 'chevron-forward'} size={Math.max(18, s(18))} color={colors.editorial.ink} />
    </Touchable>
  );
  return (
    <View accessibilityRole="toolbar" accessibilityLabel={`Page ${page} of ${totalPages}`} style={[styles.row, styles.pages, { gap: s(8), marginTop: s(4), marginBottom: s(28) }]}>
      {page > 1 ? arrow('back', page - 1) : null}
      {pageWindow(page, totalPages).map((n) => {
        const current = n === page;
        return (
          <Touchable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`Page ${n}`}
            accessibilityState={{ selected: current }}
            disabled={busy || current}
            activeOpacity={0.7}
            onPress={() => onGo(n)}
            hitSlop={6}
            style={[styles.pageBox, { width: box, height: box, backgroundColor: current ? colors.editorial.button : colors.editorial.chip }]}
          >
            <Text style={[headingFace, { color: current ? colors.editorial.onButton : colors.editorial.label, fontSize: fs(14) }]}>{n}</Text>
          </Touchable>
        );
      })}
      {page < totalPages ? arrow('forward', page + 1) : null}
    </View>
  );
}

/** A round grey kit button (view switch, filters). */
function RoundButton({ icon, color, label, badge, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; color: string; label: string; badge?: number; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const size = Math.max(36, s(36));
  return (
    <Touchable accessibilityRole="button" accessibilityLabel={label} activeOpacity={0.65} onPress={onPress} hitSlop={4} style={[styles.round, { width: size, height: size, backgroundColor: colors.editorial.chip }]}>
      <Ionicons name={icon} size={Math.max(18, s(18))} color={color} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: colors.editorial.accent }]}>
          <Text style={[headingFace, { color: '#FFFFFF', fontSize: fs(10) }]}>{badge}</Text>
        </View>
      ) : null}
    </Touchable>
  );
}

/** The kit's outlined chip with a ×, for something applied that can be taken off. */
function AppliedChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={`Remove ${label}`}
      activeOpacity={0.65}
      onPress={onRemove}
      style={[styles.row, styles.chip, { borderColor: colors.editorial.rule, minHeight: Math.max(32, s(32)), paddingHorizontal: s(12), gap: s(6) }]}
    >
      <Text numberOfLines={1} style={[headingFace, { color: colors.editorial.ink, fontSize: fs(13) }]}>{label}</Text>
      <Ionicons name="close" size={14} color={colors.editorial.body} />
    </Touchable>
  );
}

// `searchAt` comes with a search from Home, so the same words searched again still apply.
type Params = { category?: string; collection?: string; search?: string; searchAt?: string };

export default function ShopScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { s, fs, gutter, width: layoutWidth } = useEditorialLayout();
  const { cartCount } = useCart();
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const innerWidth = Math.min(layoutWidth, MAX_CONTENT_WIDTH) - gutter * 2;
  const gridGap = s(12);
  const gridWidth = Math.floor((innerWidth - gridGap) / 2);
  const productList = useRef<FlatList<CardProduct>>(null);
  // Tapping the Shop tab while on Shop scrolls back to the top.
  useScrollToTop(productList);

  // `/shop?category=women-kurta-sets` (from the home page or menu) opens that
  // department, category or product type; `collection=new-arrivals` a collection.
  const params = useLocalSearchParams<Params>();
  const [categorySlug, setCategorySlug] = useState(params.category || 'all');
  const [collection, setCollection] = useState(params.collection || '');
  const [searchInput, setSearchInput] = useState(params.search || '');
  const [search, setSearch] = useState(params.search || '');
  const [searchOpen, setSearchOpen] = useState(!!params.search);
  useEffect(() => {
    if (params.category) setCategorySlug(params.category);
    if (params.category || params.collection) setCollection(params.collection || '');
  }, [params.category, params.collection, params.searchAt]);
  useEffect(() => {
    if (params.search !== undefined) {
      setSearchInput(params.search);
      setSearch(params.search);
      setSearchOpen(true);
    }
  }, [params.search, params.searchAt]);

  // Search runs on the server, a moment after typing stops.
  useEffect(() => {
    const next = searchInput.trim();
    if (next === search) return;
    const timer = setTimeout(() => setSearch(next), 350);
    return () => clearTimeout(timer);
  }, [searchInput, search]);

  const [sort, setSort] = useState<SortKey>('newest');
  const effectiveSort: SortKey = search && sort === 'newest' ? 'relevance' : sort;
  const [selection, setSelection] = useState<FilterSelection>(EMPTY_SELECTION);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState<ViewMode>('full');
  // Product ids in the shopper's wishlist, so every heart shows its real state.
  const [likedItems, setLikedItems] = useState<Record<string, boolean>>({});
  // Hearts waiting on the server: further taps on them are ignored until it answers.
  const pendingLikes = useRef(new Set<string>());

  const [tree, setTree] = useState<CategoryNode[]>([]);
  const [products, setProducts] = useState<CardProduct[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [notice, setNotice] = useState<ListNotice | null>(null);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  // A new department, filter, sort, search or page is loading: the current products stay, dimmed.
  const [fetching, setFetching] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const request = useRef(0);

  useFocusEffect(useCallback(() => () => setMenuOpen(false), []));

  const loadTree = useCallback(() => productsApi.listCategoryTree().then(setTree).catch(() => {}), []);
  useEffect(() => { void loadTree(); }, [loadTree]);

  const baseQuery = useMemo<CatalogueQuery>(() => ({
    category: categorySlug !== 'all' ? categorySlug : undefined,
    collection: collection || undefined,
    search: search || undefined,
  }), [categorySlug, collection, search]);
  const query = useMemo<CatalogueQuery>(
    () => ({ ...baseQuery, ...selectionQuery(selection), sort: effectiveSort }),
    [baseQuery, selection, effectiveSort],
  );

  const scrollTop = () => productList.current?.scrollToOffset({ offset: 0, animated: false });

  // First page for the current query. Facets give the applied-filter labels.
  const loadFirstPage = useCallback(async (dim = true) => {
    const id = ++request.current;
    if (dim) setFetching(true);
    try {
      const [res, nextFacets] = await Promise.all([
        productsApi.list({ ...query, page: 1, limit: PAGE_SIZE }),
        productsApi.facets(query).catch(() => null),
      ]);
      if (id !== request.current) return true;
      setProducts(res.items);
      setTotal(res.pagination?.total ?? res.items.length);
      setTotalPages(Math.max(1, res.pagination?.totalPages ?? 1));
      setPage(1);
      setNotice(res.notice ?? null);
      setFacets(nextFacets);
      setStatus('ready');
      return true;
    } catch {
      if (id === request.current) setStatus((current) => (current === 'ready' ? current : 'error'));
      return false;
    } finally {
      if (id === request.current) setFetching(false);
    }
  }, [query]);

  useEffect(() => {
    setStatus((current) => (current === 'error' ? 'loading' : current));
    void loadFirstPage();
    scrollTop();
  }, [loadFirstPage]);

  // A page number: that page of the same query, in place of the current one.
  const goToPage = async (target: number) => {
    if (target < 1 || target > totalPages || target === page || fetching) return;
    haptics.selection();
    const id = ++request.current;
    setFetching(true);
    try {
      const res = await productsApi.list({ ...query, page: target, limit: PAGE_SIZE });
      if (id !== request.current) return;
      setProducts(res.items);
      setPage(target);
      setTotal(res.pagination?.total ?? total);
      setTotalPages(Math.max(1, res.pagination?.totalPages ?? totalPages));
      scrollTop();
    } catch {
      if (id === request.current) {
        haptics.error();
        Toast.fail(`Couldn’t load page ${target}`, 1.5);
      }
    } finally {
      if (id === request.current) setFetching(false);
    }
  };

  const loadWishlist = useCallback(async () => {
    if (!isAuthenticated) {
      setLikedItems({});
      return;
    }
    try {
      const res = await wishlistApi.list();
      const saved: Record<string, boolean> = {};
      for (const entry of res.data ?? []) saved[entry.productId] = true;
      setLikedItems(saved);
    } catch {
      // Keep what's showing; the next visit asks again.
    }
  }, [isAuthenticated]);

  const refresh = async () => {
    setIsRefreshing(true);
    await Promise.all([loadFirstPage(false), loadTree(), loadWishlist()]);
    setIsRefreshing(false);
  };

  // Department → category → product type for the current position.
  const path = useMemo(() => (categorySlug === 'all' ? [] : findCategoryPath(tree, categorySlug)), [tree, categorySlug]);

  const sortOption = effectiveSort === 'relevance' ? RELEVANCE : SORTS.find((o) => o.key === effectiveSort) ?? SORTS[0];
  const showSort = () => {
    Keyboard.dismiss();
    const options = search ? [RELEVANCE, ...SORTS.filter((o) => o.key !== 'newest')] : [...SORTS];
    ActionSheet.showActionSheetWithOptions({
      title: 'Sort products',
      options: [...options.map((o) => o.label), 'Cancel'],
      cancelButtonIndex: options.length,
      tintColor: colors.editorial.ink,
      userInterfaceStyle: isDark ? 'dark' : 'light',
    }, (index) => {
      if (index >= 0 && index < options.length) setSort(options[index].key === 'relevance' ? 'newest' : options[index].key);
    });
  };

  // Hearts show what's really in the wishlist, read again whenever Shop comes back into view.
  useFocusEffect(
    useCallback(() => {
      if (!authLoading) void loadWishlist();
    }, [authLoading, loadWishlist]),
  );

  const toggleLike = async (product: CardProduct) => {
    if (authLoading || pendingLikes.current.has(product.id)) return;
    if (!isAuthenticated) {
      Toast.info('Please log in to add items to your wishlist', 2);
      router.push('/login');
      return;
    }
    const wasLiked = !!likedItems[product.id];
    pendingLikes.current.add(product.id);
    // The heart answers at once and goes back if the server says no.
    setLikedItems((current) => ({ ...current, [product.id]: !wasLiked }));
    try {
      const res = await wishlistApi.toggle(product.id);
      const added = res.action === 'added';
      setLikedItems((current) => ({ ...current, [product.id]: added }));
      Toast.success(added ? 'Added to wishlist' : 'Removed from wishlist', 1.5);
    } catch {
      setLikedItems((current) => ({ ...current, [product.id]: wasLiked }));
      haptics.error();
      Toast.fail('Could not update wishlist', 1.5);
    } finally {
      pendingLikes.current.delete(product.id);
    }
  };

  const openProduct = (product: CardProduct) => {
    prefetchProductImage(product.image);
    router.push(`/product/${product.slug || product.id}` as any);
  };
  const openBag = () => router.push(isAuthenticated ? '/bag' : '/login');

  const filterChips = appliedChips(selection, facets);
  const activeFilters = selectionCount(selection);
  const clearSearch = () => {
    setSearchInput('');
    setSearch('');
  };
  const clearAll = () => {
    setSelection(EMPTY_SELECTION);
    clearSearch();
    setCollection('');
    if (notice) setCategorySlug('all');
  };

  const collectionLabel = collection === 'new-arrivals' ? 'New arrivals' : collection === 'sale' ? 'Sale' : collection;
  const countLabel = (path[path.length - 1]?.name || collectionLabel || (total === 1 ? 'product' : 'products')).toUpperCase();

  // What is applied, as the kit's removable chips: the category path, the collection, the
  // search and each filter. Taking off a category steps up to its parent.
  const applied = [
    ...path.map((node, i) => ({
      key: `cat-${node.slug}`,
      label: node.name,
      remove: () => setCategorySlug(i === 0 ? 'all' : path[i - 1].slug),
    })),
    ...(collectionLabel ? [{ key: 'collection', label: collectionLabel, remove: () => setCollection('') }] : []),
    ...(search ? [{ key: 'search', label: `“${search}”`, remove: clearSearch }] : []),
    ...filterChips.map((chip) => ({ key: chip.key, label: chip.label, remove: () => setSelection(chip.remove(selection)) })),
  ];

  const ink = colors.editorial.ink;
  const muted = colors.editorial.muted;

  const listHeader = (
    <View style={{ paddingTop: s(16) }}>
      {searchOpen ? (
        <View style={[styles.row, { borderBottomColor: colors.editorial.rule, borderBottomWidth: StyleSheet.hairlineWidth * 2, marginBottom: s(14), gap: s(8) }]}>
          <Ionicons name="search-outline" size={18} color={muted} />
          <TextInput
            accessibilityLabel="Search clothing"
            placeholder="Search clothing"
            placeholderTextColor={muted}
            value={searchInput}
            onChangeText={setSearchInput}
            autoFocus={!search}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => { setSearch(searchInput.trim()); Keyboard.dismiss(); }}
            style={[headingFace, styles.flex, { color: ink, fontSize: fs(15), minHeight: 44 }]}
          />
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Close search"
            onPress={() => { clearSearch(); setSearchOpen(false); Keyboard.dismiss(); }}
            style={styles.iconTouch}
          >
            <Ionicons name="close" size={18} color={muted} />
          </Touchable>
        </View>
      ) : null}

      <View style={[styles.row, { justifyContent: 'space-between', gap: s(8) }]}>
        <Text numberOfLines={1} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.4} style={[headingFace, styles.flex, { color: ink, fontSize: fs(13), letterSpacing: fs(13) * 0.1 }]}>
          {total === null ? ' ' : `${total} ${countLabel}`}
        </Text>
        <Touchable
          accessibilityRole="button"
          accessibilityLabel={`Sort products, ${sortOption.label}`}
          activeOpacity={0.65}
          onPress={showSort}
          style={[styles.row, styles.pill, { backgroundColor: colors.editorial.chip, minHeight: Math.max(36, s(36)), paddingHorizontal: s(14), gap: s(6) }]}
        >
          <Text style={[headingFace, { color: ink, fontSize: fs(13) }]}>{sortOption.short}</Text>
          <Ionicons name="caret-down" size={10} color={muted} />
        </Touchable>
        <RoundButton
          icon={NEXT_VIEW[view].icon}
          color={muted}
          label={NEXT_VIEW[view].label}
          onPress={() => { haptics.selection(); setView(NEXT_VIEW[view].next); }}
        />
        <RoundButton
          icon="filter-outline"
          color={colors.editorial.accent}
          label={`Filters${activeFilters ? `, ${activeFilters} applied` : ''}`}
          badge={activeFilters}
          onPress={() => { Keyboard.dismiss(); setFiltersOpen(true); }}
        />
      </View>

      {applied.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginTop: s(12), marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, gap: s(8) }}>
          {applied.map((chip) => <AppliedChip key={chip.key} label={chip.label} onRemove={chip.remove} />)}
        </ScrollView>
      ) : null}
      <View style={{ height: s(16) }} />
    </View>
  );

  const listFooter = (
    <View>
      {fetching && status === 'ready' ? <ActivityIndicator style={{ marginBottom: s(16) }} color={muted} accessibilityLabel="Loading products" /> : null}
      <PageNumbers page={page} totalPages={totalPages} busy={fetching} onGo={(n) => void goToPage(n)} />
      <View style={{ marginHorizontal: -gutter }}>
        <EditorialFooter
          links={[
            { label: 'Shop', onPress: () => { clearAll(); setCategorySlug('all'); } },
            { label: 'My Orders', onPress: () => router.push(isAuthenticated ? '/orders' : '/login') },
            { label: 'Privacy', onPress: () => router.push('/privacy') },
          ]}
        />
      </View>
    </View>
  );

  return (
    <View style={[styles.flex, { backgroundColor: colors.editorial.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <EditorialHeader
        cartCount={cartCount}
        onOpenMenu={() => setMenuOpen(true)}
        onSearch={() => setSearchOpen((open) => !open || !!search)}
        onOpenBag={openBag}
      />

      <View style={[styles.flex, styles.column]}>
        {status === 'loading' ? (
          <View style={{ paddingHorizontal: gutter }}>
            {listHeader}
            <Skeleton label="Loading products">
              <Bone width={innerWidth} height={Math.round((innerWidth * 4) / 3)} radius={0} />
              <Bone width="40%" height={16} style={{ marginTop: s(12) }} />
              <Bone width="70%" height={14} style={{ marginTop: s(8) }} />
            </Skeleton>
          </View>
        ) : status === 'error' ? (
          <View style={[styles.empty, { paddingHorizontal: gutter, gap: s(12) }]}>
            <Ionicons name="cloud-offline-outline" size={32} color={muted} />
            <Text style={[headingFace, { color: ink, fontSize: fs(16) }]}>Couldn’t load the shop</Text>
            <Text style={[headingFace, { color: colors.editorial.body, fontSize: fs(13), textAlign: 'center' }]}>Check your connection and try again.</Text>
            <Touchable
              accessibilityRole="button"
              onPress={() => { setStatus('loading'); void loadFirstPage(); void loadTree(); }}
              style={[styles.outline, { borderColor: colors.editorial.rule, paddingHorizontal: s(28), minHeight: 44 }]}
            >
              <Text style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: 1.5 }]}>TRY AGAIN</Text>
            </Touchable>
          </View>
        ) : (
          <FlatList
            key={view}
            ref={productList}
            data={products}
            keyExtractor={(product) => product.id}
            numColumns={view === 'grid' ? 2 : 1}
            columnWrapperStyle={view === 'grid' ? { gap: gridGap, marginBottom: s(20) } : undefined}
            renderItem={({ item, index }) => (
              // Cards rise in one after another; new results fade in when the query changes.
              <Reveal delay={staggerDelay((view === 'grid' ? Math.floor(index / 2) : index) % 4, 60)}>
                {view === 'grid' ? (
                  <View>
                    <EditorialProductCard product={item} width={gridWidth} imageRatio={200 / 165} nameSize={12} onOpen={openProduct} />
                    <View style={[styles.heartSpot, { top: Math.round(gridWidth * (200 / 165)) - 48, right: 0 }]}>
                      <Heart saved={!!likedItems[item.id]} name={item.name} onPress={() => void toggleLike(item)} size={18} />
                    </View>
                  </View>
                ) : view === 'list' ? (
                  <ListProductCard product={item} width={innerWidth} saved={!!likedItems[item.id]} onSave={() => void toggleLike(item)} onOpen={() => openProduct(item)} />
                ) : (
                  <FullProductCard product={item} width={innerWidth} saved={!!likedItems[item.id]} onSave={() => void toggleLike(item)} onOpen={() => openProduct(item)} />
                )}
              </Reveal>
            )}
            ListHeaderComponent={listHeader}
            ListFooterComponent={products.length ? listFooter : null}
            contentContainerStyle={{ paddingHorizontal: gutter, flexGrow: 1 }}
            style={fetching && status === 'ready' ? styles.dimmed : undefined}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={muted} colors={[ink]} />}
            ListEmptyComponent={
              <View style={[styles.empty, { gap: s(12) }]}>
                <Ionicons name={notice ? 'information-circle-outline' : 'search-outline'} size={32} color={muted} />
                <Text style={[headingFace, { color: ink, fontSize: fs(16), textAlign: 'center' }]}>{notice ? `${notice.name} is no longer sold` : 'No products found'}</Text>
                <Text style={[headingFace, { color: colors.editorial.body, fontSize: fs(13), textAlign: 'center' }]}>
                  {notice ? notice.message : search ? `Nothing matches “${search}” with these filters.` : 'Nothing matches these filters. Remove one to see more.'}
                </Text>
                <Touchable accessibilityRole="button" onPress={clearAll} style={[styles.outline, { borderColor: colors.editorial.rule, paddingHorizontal: s(28), minHeight: 44 }]}>
                  <Text style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: 1.5 }]}>{notice ? 'SHOP CLOTHING' : 'CLEAR FILTERS'}</Text>
                </Touchable>
              </View>
            }
          />
        )}
      </View>

      <FilterSheet
        visible={filtersOpen}
        baseQuery={baseQuery}
        selection={selection}
        onApply={(next) => { setSelection(next); setFiltersOpen(false); }}
        onClose={() => setFiltersOpen(false)}
      />
      <EditorialMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        departments={tree}
        isAuthenticated={isAuthenticated}
        user={user}
        onLogout={() => void logout()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  prices: { alignItems: 'flex-end' },
  tag: { position: 'absolute', paddingHorizontal: 8, paddingVertical: 4 },
  heart: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  heartSpot: { position: 'absolute' },
  sizeDot: { borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  pill: { borderRadius: 999 },
  round: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  chip: { borderWidth: 1, borderRadius: 999 },
  pages: { justifyContent: 'center' },
  pageBox: { alignItems: 'center', justifyContent: 'center' },
  iconTouch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48 },
  outline: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dimmed: { opacity: 0.55 },
});
