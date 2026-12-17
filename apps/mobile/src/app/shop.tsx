import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useLocalSearchParams, useRouter, useScrollToTop } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ActionSheet, Card, InputItem, Toast } from '@ant-design/react-native';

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
import { ColorDot } from '@/components/ui/color-dot';
import { ProductCardSkeleton, Skeleton } from '@/components/ui/skeleton';
import { QuickAddButton, quickAddCompact } from '@/components/product/QuickAddButton';
import { wishlistApi } from '@/services/wishlist-api';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { HeartButton } from '@/components/ui/heart-button';
import { IconButton } from '@/components/ui/icon-button';
import { PressableScale } from '@/components/ui/pressable';
import { FadeImage } from '@/components/ui/fade-image';
import { prefetchProductImage } from '@/utils/sized-image';
import { Reveal, staggerDelay } from '@/components/ui/motion';
import { Touchable } from '@/components/ui/touchable';
import { font, haptics, pressScale, shape, typography, useAppTheme } from '@/theme';

// The installed Ant Design declaration omits the children rendered by Card.Body.
const CardBody = Card.Body as React.ComponentType<
  React.PropsWithChildren<React.ComponentProps<typeof Card.Body>>
>;

/** Shown while a product photo loads or when it fails. */
const PLACEHOLDER = require('@/assets/images/p1.webp');
const PAGE_SIZE = 20;

// Sorted by the server across the whole result, before paging.
const SORTS = [
  { key: 'newest', label: 'Newest' },
  { key: 'price_asc', label: 'Price: low to high' },
  { key: 'price_desc', label: 'Price: high to low' },
] as const;
const RELEVANCE = { key: 'relevance', label: 'Best match' } as const;
type SortKey = (typeof SORTS)[number]['key'] | typeof RELEVANCE.key;

function ProductImage({ imageUrl, style, width, recyclingKey }: {
  imageUrl?: string;
  style: StyleProp<ImageStyle>;
  /** Card width in points, so a resized copy is downloaded instead of the original. */
  width: number;
  recyclingKey?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [imageUrl]);
  const source: ImageSourcePropType = !imageUrl || failed ? PLACEHOLDER : { uri: imageUrl };
  return <FadeImage source={source} style={style} resizeMode="cover" displayWidth={width} recyclingKey={recyclingKey} onError={() => setFailed(true)} />;
}

function ShopProductCard({ product, width, compactAdd, saved, onSave }: {
  product: CardProduct;
  width: number;
  /** Narrow cards (iPhone SE / mini, 360 dp Android) get the round "+" so the price stays on one line. */
  compactAdd: boolean;
  saved: boolean;
  onSave: () => void;
}) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const tag = product.tag;

  return (
    <Card style={[styles.productCard, { width, backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
      <CardBody style={styles.cardBody}>
        <PressableScale
          accessibilityLabel={`View ${product.name}, ${product.price}`}
          scaleTo={pressScale.card}
          style={styles.productLink}
          onPress={() => {
            prefetchProductImage(product.image);
            router.push(`/product/${product.slug || product.id}` as any);
          }}>
          <View style={[styles.productImageFrame, { backgroundColor: colors.surface.muted }]}>
            <ProductImage imageUrl={product.image} style={styles.productImage} width={width} recyclingKey={product.id} />
            {!!tag && <View style={[styles.productTag, { backgroundColor: colors.surface.default }]}>
              <Text style={[styles.productTagText, { color: colors.text.primary }]}>{tag}</Text>
            </View>}
          </View>
          <View style={styles.productInfo}>
            <View style={styles.swatches} accessible={false}>
              {product.colors.map((color, index) => <ColorDot key={`${color}-${index}`} color={color} />)}
            </View>
            <Text style={[styles.productName, { color: colors.text.primary }]} numberOfLines={2}>{product.name}</Text>
            <View style={styles.productDetails}>
              <Text style={[styles.productSubtitle, { color: colors.text.secondary }]} numberOfLines={1}>{product.subtitle}</Text>
              {!!product.rating && <View style={styles.rating} accessible accessibilityLabel={`Rated ${product.rating} out of 5`}>
                <Ionicons name="star" size={11} color={colors.commerce.rating} />
                <Text style={[styles.ratingText, { color: colors.text.secondary }]}>{product.rating}</Text>
              </View>}
            </View>
          </View>
        </PressableScale>
        <HeartButton
          active={saved}
          onToggle={onSave}
          accessibilityLabel={`${saved ? 'Remove' : 'Save'} ${product.name} ${saved ? 'from' : 'to'} wishlist`}
          style={styles.saveButton}
        />
        <View style={styles.productFooter}>
          <View style={styles.productPrices}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.price, { color: colors.text.primary }]}>{product.price}</Text>
            {!!product.oldPrice && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.oldPrice, { color: colors.text.tertiary }]}>{product.oldPrice}</Text>}
          </View>
          <QuickAddButton product={product} compact={compactAdd} />
        </View>
      </CardBody>
    </Card>
  );
}

// `searchAt` comes with a search from Home, so the same words searched again still apply.
type Params = { category?: string; collection?: string; search?: string; searchAt?: string };

export default function ShopScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { cartCount } = useCart();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(width, 720);
  const cardWidth = (contentWidth - 56) / 2;
  const compactAdd = quickAddCompact(cardWidth);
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
  useEffect(() => {
    if (params.category) setCategorySlug(params.category);
    if (params.category || params.collection) setCollection(params.collection || '');
  }, [params.category, params.collection, params.searchAt]);
  useEffect(() => {
    if (params.search !== undefined) { setSearchInput(params.search); setSearch(params.search); }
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
  const [searchFocused, setSearchFocused] = useState(false);
  // Product ids in the shopper's wishlist, so every heart shows its real state.
  const [likedItems, setLikedItems] = useState<Record<string, boolean>>({});
  // Hearts waiting on the server: further taps on them are ignored until it answers.
  const pendingLikes = useRef(new Set<string>());

  const [tree, setTree] = useState<CategoryNode[]>([]);
  const [products, setProducts] = useState<CardProduct[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [notice, setNotice] = useState<ListNotice | null>(null);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  // A new department, filter, sort or search is loading: the current products stay, dimmed.
  const [fetching, setFetching] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const request = useRef(0);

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
      setHasNext(!!res.pagination?.hasNext);
      setPage(1);
      setNotice(res.notice ?? null);
      setFacets(nextFacets);
      setMoreError(false);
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
    productList.current?.scrollToOffset({ offset: 0, animated: false });
  }, [loadFirstPage]);

  const loadMore = async () => {
    if (!hasNext || loadingMore || status !== 'ready') return;
    const id = request.current;
    setLoadingMore(true);
    try {
      const res = await productsApi.list({ ...query, page: page + 1, limit: PAGE_SIZE });
      if (id !== request.current) return;
      setProducts((current) => [...current, ...res.items.filter((p) => !current.some((c) => c.id === p.id))]);
      setPage(page + 1);
      setHasNext(!!res.pagination?.hasNext);
      setMoreError(false);
    } catch {
      // Shown under the list with Try again; scrolling to the end retries too.
      if (id === request.current) setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const refresh = async () => {
    setIsRefreshing(true);
    await Promise.all([loadFirstPage(false), loadTree(), loadWishlist()]);
    setIsRefreshing(false);
  };

  // Department → category → product type rows for the current position.
  const path = useMemo(() => (categorySlug === 'all' ? [] : findCategoryPath(tree, categorySlug)), [tree, categorySlug]);
  const [department, category] = path;
  const typeParent = category ?? null;

  const choose = (slug: string) => {
    setCategorySlug(slug);
    setCollection('');
  };

  const sortLabel = effectiveSort === 'relevance' ? RELEVANCE.label : SORTS.find((s) => s.key === effectiveSort)?.label ?? 'Sort';
  const showSort = () => {
    Keyboard.dismiss();
    const options = search ? [RELEVANCE, ...SORTS.filter((s) => s.key !== 'newest')] : [...SORTS];
    ActionSheet.showActionSheetWithOptions({
      title: 'Sort products',
      options: [...options.map((o) => o.label), 'Cancel'],
      cancelButtonIndex: options.length,
      tintColor: colors.text.primary,
      userInterfaceStyle: isDark ? 'dark' : 'light',
    }, (index) => {
      if (index >= 0 && index < options.length) setSort(options[index].key === 'relevance' ? 'newest' : options[index].key);
    });
  };

  // Hearts show what's really in the wishlist, read again whenever Shop comes back into view.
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
  const chips = appliedChips(selection, facets);
  const activeFilters = selectionCount(selection);
  const clearAll = () => {
    setSelection(EMPTY_SELECTION);
    setSearchInput('');
    setSearch('');
    setCollection('');
    if (notice) setCategorySlug('all');
  };

  const collectionLabel = collection === 'new-arrivals' ? 'New arrivals' : collection === 'sale' ? 'Sale' : collection;

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background.default }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.page}>
        <View style={[styles.header, { borderBottomColor: colors.border.subtle }]}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[styles.title, { color: colors.text.primary }]}>Shop</Text>
          <IconButton
            icon="bag-handle-outline"
            accessibilityLabel={`Open bag, ${cartCount} items`}
            size="lg"
            badge={cartCount}
            disabled={authLoading}
            onPress={() => router.push(isAuthenticated ? '/bag' : '/login')}
          />
        </View>

        <View style={styles.searchArea}>
          <View style={[styles.searchFrame, { borderColor: searchFocused ? colors.border.focus : colors.border.control, backgroundColor: colors.surface.default }]}>
            <InputItem
              last clear labelNumber={1.4}
              accessibilityLabel="Search clothing"
              placeholder="Search clothing"
              placeholderTextColor={colors.text.tertiary}
              value={searchInput}
              onChange={setSearchInput}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={() => { setSearch(searchInput.trim()); Keyboard.dismiss(); }}
              styles={{ container: styles.searchInputContainer, input: { color: colors.text.primary, fontSize: typography.bodyLarge.fontSize } }}>
              <Ionicons name="search-outline" size={20} color={colors.icon.secondary} />
            </InputItem>
          </View>
        </View>

        {/* Departments, then the chosen department's categories, then the chosen category's types. */}
        <View style={styles.filterArea}>
          <ChipRow>
            <Chip label="All" selected={categorySlug === 'all' && !collection} onPress={() => choose('all')} />
            {tree.map((dept) => (
              <Chip key={dept.id} label={dept.name} selected={department?.slug === dept.slug} onPress={() => choose(dept.slug)} />
            ))}
          </ChipRow>
          {!!department?.children.length && (
            <ChipRow>
              <Chip label={`All ${department.name}`} count={department.productCount} selected={path.length === 1} onPress={() => choose(department.slug)} />
              {department.children.map((cat) => (
                <Chip key={cat.id} label={cat.name} count={cat.productCount} selected={category?.slug === cat.slug} onPress={() => choose(cat.slug)} />
              ))}
            </ChipRow>
          )}
          {!!typeParent && typeParent.children.length > 1 && (
            <ChipRow>
              <Chip label={`All ${typeParent.name}`} selected={path.length === 2} onPress={() => choose(typeParent.slug)} />
              {typeParent.children.map((type) => (
                <Chip key={type.id} label={type.name} count={type.productCount} selected={path[2]?.slug === type.slug} onPress={() => choose(type.slug)} />
              ))}
            </ChipRow>
          )}
        </View>

        <View style={styles.resultsHeader}>
          <View style={styles.resultStatus}>
            <Text numberOfLines={1} accessibilityLiveRegion="polite" style={[styles.resultsCount, { color: colors.text.secondary }]}>
              {total === null ? ' ' : `${total} ${total === 1 ? 'product' : 'products'}`}{collectionLabel ? ` · ${collectionLabel}` : ''}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Touchable accessibilityRole="button" accessibilityLabel={`Filters${activeFilters ? `, ${activeFilters} applied` : ''}`} activeOpacity={0.65} onPress={() => { Keyboard.dismiss(); setFiltersOpen(true); }} style={styles.sortButton}>
              <Ionicons name="options-outline" size={16} color={colors.icon.primary} />
              <Text style={[styles.sortLabel, { color: colors.text.primary }]}>{activeFilters ? `Filters (${activeFilters})` : 'Filters'}</Text>
            </Touchable>
            <Touchable accessibilityRole="button" accessibilityLabel={`Sort products, ${sortLabel}`} activeOpacity={0.65} onPress={showSort} style={styles.sortButton}>
              <Ionicons name="swap-vertical-outline" size={16} color={colors.icon.primary} />
              <Text style={[styles.sortLabel, { color: colors.text.primary }]}>{sortLabel}</Text>
            </Touchable>
          </View>
        </View>

        {chips.length > 0 && (
          <ChipRow style={styles.appliedRow}>
            {chips.map((chip) => (
              <Chip key={chip.key} label={chip.label} icon="close" selected accessibilityLabel={`Remove ${chip.label}`} onPress={() => setSelection(chip.remove(selection))} />
            ))}
            <Chip label="Clear all" onPress={() => setSelection(EMPTY_SELECTION)} />
          </ChipRow>
        )}

        {status === 'loading' ? (
          <Skeleton label="Loading products" style={styles.skeletonGrid}>
            {[0, 1, 2, 3].map((key) => <ProductCardSkeleton key={key} width={cardWidth} cardRadius={shape.card} />)}
          </Skeleton>
        ) : status === 'error' ? (
          <View style={styles.empty}>
            <Ionicons name="cloud-offline-outline" size={32} color={colors.icon.tertiary} />
            <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>Couldn’t load the shop</Text>
            <Text style={[styles.emptyDescription, { color: colors.text.secondary }]}>Check your connection and try again.</Text>
            <Button title="Try again" size="md" onPress={() => { setStatus('loading'); void loadFirstPage(); void loadTree(); }} style={styles.resetButton} />
          </View>
        ) : (
          <FlatList
            ref={productList}
            data={products}
            keyExtractor={(product) => product.id}
            numColumns={2}
            renderItem={({ item, index }) => (
              // Cards rise in row by row; new results fade in when the filter or search changes.
              <Reveal delay={staggerDelay(Math.floor(index / 2) % 4, 60)}>
                <ShopProductCard product={item} width={cardWidth} compactAdd={compactAdd} saved={!!likedItems[item.id]} onSave={() => void toggleLike(item)} />
              </Reveal>
            )}
            onEndReached={loadMore}
            onEndReachedThreshold={0.6}
            ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.more} color={colors.icon.secondary} accessibilityLabel="Loading more products" /> : moreError ? (
              <View style={styles.moreError}>
                <Text style={[styles.moreErrorText, { color: colors.text.secondary }]}>Couldn’t load more products.</Text>
                <Button title="Try again" variant="outline" size="sm" onPress={() => void loadMore()} />
              </View>
            ) : null}
            contentContainerStyle={styles.listContent}
            style={fetching && status === 'ready' ? styles.dimmed : undefined}
            columnWrapperStyle={styles.productRow}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.text.primary} colors={[colors.action.primary]} progressBackgroundColor={colors.surface.raised} />}
            ListEmptyComponent={<View style={styles.empty}>
              <Ionicons name={notice ? 'information-circle-outline' : 'search-outline'} size={32} color={colors.icon.tertiary} />
              <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>{notice ? `${notice.name} is no longer sold` : 'No products found'}</Text>
              <Text style={[styles.emptyDescription, { color: colors.text.secondary }]}>
                {notice ? notice.message : search ? `Nothing matches “${search}” with these filters.` : 'Nothing matches these filters. Remove one to see more.'}
              </Text>
              <Button title={notice ? 'Shop clothing' : 'Clear filters'} size="md" onPress={clearAll} style={styles.resetButton} />
            </View>}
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
    </SafeAreaView>
  );
}

function ChipRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={style} contentContainerStyle={styles.filterRow}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  header: {
    minHeight: 62,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { ...typography.display },
  searchArea: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 20 },
  searchFrame: { minHeight: 52, borderWidth: 1, borderRadius: shape.input, overflow: 'hidden' },
  searchInputContainer: { height: 52, borderBottomWidth: 0, marginLeft: 0, paddingLeft: 16, paddingRight: 16 },
  filterArea: { marginBottom: 10, gap: 6 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16, flexShrink: 0 },
  appliedRow: { flexGrow: 0, marginBottom: 12 },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingHorizontal: 20 },
  more: { paddingVertical: 20 },
  moreError: { alignItems: 'center', gap: 10, paddingVertical: 20 },
  moreErrorText: { ...typography.bodySmall },
  dimmed: { opacity: 0.55 },
  filterRow: { paddingHorizontal: 20, paddingVertical: 4, alignItems: 'center', gap: 8 },
  resultsHeader: { minHeight: 50, paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // Takes what's left of the row and shortens its text, so Filters and Sort always fit.
  resultStatus: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultsCount: { ...typography.caption },
  sortButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  sortLabel: { ...typography.labelSmall },
  listContent: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 28, flexGrow: 1, rowGap: 20 },
  productRow: { gap: 16, alignItems: 'stretch' },
  productCard: { overflow: 'hidden', paddingBottom: 0, borderWidth: 1 },
  cardBody: { borderTopWidth: 0, paddingVertical: 0 },
  productLink: { flexGrow: 1 },
  productImageFrame: { width: '100%', aspectRatio: 1, position: 'relative' },
  productImage: { width: '100%', height: '100%' },
  productTag: { position: 'absolute', top: 10, left: 10, paddingVertical: 3, paddingHorizontal: 7, borderRadius: 6, maxWidth: '62%' },
  productTagText: { ...typography.badge },
  saveButton: { position: 'absolute', top: 8, right: 8 },
  productInfo: { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 6 },
  swatches: { flexDirection: 'row', gap: 5, marginBottom: 10 },
  productName: { ...typography.label, ...font('semibold') },
  productDetails: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 4 },
  productSubtitle: { flex: 1, ...typography.caption },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { ...typography.labelSmall },
  productFooter: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  productPrices: { flex: 1, justifyContent: 'center', gap: 2 },
  price: { ...typography.priceSmall },
  oldPrice: { ...typography.caption, textDecorationLine: 'line-through' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: 20 },
  emptyTitle: { ...typography.titleLarge, marginTop: 16 },
  emptyDescription: { ...typography.body, textAlign: 'center', marginTop: 8, maxWidth: 280 },
  resetButton: { marginTop: 24, alignSelf: 'center' },
});
