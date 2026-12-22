import { Ionicons } from '@expo/vector-icons';
import { ActionSheet } from '@ant-design/react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SALE_CARD_GAP, SALE_CARD_SIZE, SaleCard, type SaleCardData } from '@/components/store/sale-card';
import { StoreHeader, type StoreTab } from '@/components/store/store-header';
import { StoreProductCard } from '@/components/store/store-product-card';
import { STORE_GUTTER } from '@/components/store/store-shared';
import { Button } from '@/components/ui/button';
import { ProductCardSkeleton, Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { ORDER_STATUS_NOTE, RETURNS_DETAIL, RETURNS_NOTE, SHIPPING_NOTE } from '@/constants/store-policy';
import { productsApi, type CardProduct, type CategoryNode } from '@/services/products-api';
import { font, haptics, typography, useAppTheme } from '@/theme';
import { useOpenSearch } from '@/hooks/use-open-search';

// ─── Sorting ──────────────────────────────────────────────────────────────────
// Price and newest are sorted by the server across the whole catalogue, page by page. The API
// has no popularity order, so Popularity loads the catalogue (up to POPULARITY_MAX_PAGES pages)
// and orders it by number of reviews, then rating.
const SORTS = [
  { key: 'popularity', label: 'Popularity' },
  { key: 'price_asc', label: 'Price: low to high' },
  { key: 'price_desc', label: 'Price: high to low' },
  { key: 'newest', label: 'Newest' },
] as const;
type SortKey = (typeof SORTS)[number]['key'];

const PAGE_SIZE = 20;
/** The API's largest page. */
const POPULARITY_PAGE_SIZE = 50;
const POPULARITY_MAX_PAGES = 6;
const GRID_GAP = 15;

function byPopularity(a: CardProduct, b: CardProduct) {
  return (b.reviewsCount ?? 0) - (a.reviewsCount ?? 0) || (Number(b.rating) || 0) - (Number(a.rating) || 0);
}

// ─── Sale cards ───────────────────────────────────────────────────────────────
// Each card opens a real category; the first slug that exists in the live tree (with products)
// is used. Its saving is the largest genuine one in that category, read from the API.
const SALE_CARD_SOURCES = [
  { key: 'festive', title: 'Festive Kurtas', tone: 'warm', slugs: ['women-kurta-sets', 'men-kurtas', 'men-kurta-pyjama-sets', 'women-indian-wear', 'men-indian-wear'] },
  { key: 'street', title: 'Street Wear', tone: 'cool', slugs: ['men-jeans-bottomwear', 'women-jeans-bottomwear', 'men-cargos', 'men-t-shirts-shirts'] },
] as const;

function flatten(nodes: CategoryNode[]): CategoryNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);
}

/** "−25%" → 25. */
function savingOf(tag?: string | null) {
  const match = tag?.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

async function loadSaleCards(): Promise<SaleCardData[]> {
  const categories = flatten(await productsApi.listCategoryTree());
  const cards = await Promise.all(
    SALE_CARD_SOURCES.map(async (source) => {
      const category = source.slugs
        .map((slug) => categories.find((c) => c.slug === slug))
        .find((c) => c && c.productCount > 0);
      if (!category) return null;
      // Sorted by saving, so the first product carries the category's biggest real discount.
      const { items } = await productsApi.list({ category: category.slug, sort: 'discount_desc', limit: 1 });
      const top = items[0];
      const maxSaving = savingOf(top?.tag);
      const card: SaleCardData = {
        key: source.key,
        title: source.title,
        categorySlug: category.slug,
        tone: source.tone,
        maxSaving,
        image: top?.image || undefined,
        description: maxSaving > 0
          ? `Check out our sale items with discounts up to ${maxSaving}%.`
          : `Explore ${category.productCount} ${category.productCount === 1 ? 'style' : 'styles'} in ${category.name}.`,
      };
      return card;
    }),
  );
  return cards.filter((card): card is SaleCardData => card !== null);
}

// ─── Screen ───────────────────────────────────────────────────────────────────

/**
 * Eco's store front, Products tab (UIPro "26 Products"): banner, store row, tabs, sale cards,
 * sort bar and the product grid. Products, prices and ratings come from the catalogue API.
 */
export default function StoreProductsScreen() {
  const router = useRouter();
  const openSearch = useOpenSearch();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { colors, isDark } = useAppTheme();

  const contentWidth = Math.min(windowWidth, 720);
  const columnWidth = (contentWidth - insets.left - insets.right - STORE_GUTTER * 2 - GRID_GAP) / 2;

  const [tab, setTab] = useState<StoreTab>('products');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [sort, setSort] = useState<SortKey>('popularity');

  const [products, setProducts] = useState<CardProduct[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [saleCards, setSaleCards] = useState<SaleCardData[]>([]);
  // Only the newest request may update the list, so quick sort changes can't mix results.
  const requestId = useRef(0);

  const loadFirstPage = useCallback(async (sortKey: SortKey) => {
    const id = ++requestId.current;
    setError(false);
    try {
      if (sortKey === 'popularity') {
        const all: CardProduct[] = [];
        for (let p = 1; p <= POPULARITY_MAX_PAGES; p++) {
          const res = await productsApi.list({ sort: 'newest', page: p, limit: POPULARITY_PAGE_SIZE });
          all.push(...res.items);
          if (!res.pagination?.hasNext) break;
        }
        if (id !== requestId.current) return;
        setProducts(all.sort(byPopularity));
        setPage(1);
        setHasMore(false);
      } else {
        const res = await productsApi.list({ sort: sortKey, page: 1, limit: PAGE_SIZE });
        if (id !== requestId.current) return;
        setProducts(res.items);
        setPage(1);
        setHasMore(!!res.pagination?.hasNext);
      }
    } catch (err) {
      console.warn('Failed to load store products:', err);
      if (id === requestId.current) setError(true);
    }
  }, []);

  useEffect(() => {
    setIsLoading(true);
    void loadFirstPage(sort).finally(() => setIsLoading(false));
  }, [sort, loadFirstPage]);

  useEffect(() => {
    loadSaleCards().then(setSaleCards).catch((err) => console.warn('Failed to load sale cards:', err));
  }, []);

  const loadMore = async () => {
    if (!hasMore || isLoadingMore || isLoading || sort === 'popularity') return;
    const id = requestId.current;
    setIsLoadingMore(true);
    try {
      const res = await productsApi.list({ sort, page: page + 1, limit: PAGE_SIZE });
      if (id !== requestId.current) return;
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((p) => !seen.has(p.id))];
      });
      setPage((p) => p + 1);
      setHasMore(!!res.pagination?.hasNext);
    } catch {
      // The next scroll to the end tries again.
    } finally {
      setIsLoadingMore(false);
    }
  };

  const refresh = async () => {
    setIsRefreshing(true);
    await Promise.allSettled([loadFirstPage(sort), loadSaleCards().then(setSaleCards)]);
    setIsRefreshing(false);
  };

  const sortLabel = SORTS.find((s) => s.key === sort)?.label ?? 'Popularity';
  const showSortOptions = () => {
    ActionSheet.showActionSheetWithOptions(
      {
        title: 'Sort products',
        options: [...SORTS.map((s) => s.label), 'Cancel'],
        cancelButtonIndex: SORTS.length,
        tintColor: colors.text.primary,
        userInterfaceStyle: isDark ? 'dark' : 'light',
      },
      (index) => {
        if (index >= 0 && index < SORTS.length && SORTS[index].key !== sort) {
          haptics.selection();
          setSort(SORTS[index].key);
        }
      },
    );
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const openProduct = (item: CardProduct) => router.push(`/product/${item.slug || item.id}` as any);
  const selectTab = (next: StoreTab) => {
    if (next === 'shop-front') router.push('/');
    else setTab(next);
  };

  // ─── Header (scrolls with the list) ─────────────────────────────────
  const header = (
    <View>
      <StoreHeader activeTab={tab} onSelectTab={selectTab} onBack={goBack} onSearch={openSearch} />

      {tab === 'products' ? (
        <>
          {saleCards.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              snapToInterval={SALE_CARD_SIZE + SALE_CARD_GAP}
              snapToAlignment="start"
              contentContainerStyle={styles.saleRail}
            >
              {saleCards.map((card) => (
                <SaleCard
                  key={card.key}
                  card={card}
                  onPress={() => router.push({ pathname: '/shop', params: { category: card.categorySlug } })}
                />
              ))}
            </ScrollView>
          ) : (
            <View style={styles.saleRailSpacer} />
          )}

          {/* Sort By: Popularity · list/grid toggle */}
          <View style={styles.sortRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sort by ${sortLabel}. Change sort order`}
              onPress={showSortOptions}
              style={styles.sortButton}
            >
              <Text maxFontSizeMultiplier={1.3} style={[styles.sortText, { color: colors.store.ink }]}>
                Sort By: <Text style={[styles.sortText, { color: colors.store.accent }]}>{sortLabel}</Text>
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.store.accent} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={layout === 'grid' ? 'Show as list' : 'Show as grid'}
              onPress={() => {
                haptics.selection();
                setLayout((l) => (l === 'grid' ? 'list' : 'grid'));
              }}
              style={styles.iconBtn}
            >
              <Ionicons name={layout === 'grid' ? 'list' : 'grid-outline'} size={24} color={colors.store.ink} />
            </Pressable>
          </View>
        </>
      ) : null}
    </View>
  );

  // ─── Store Profile (placeholder until the store has a profile screen) ──
  if (tab === 'store-profile') {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background.default }]}>
        <StatusBar style="light" />
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
          {header}
          <StoreProfile />
        </ScrollView>
      </View>
    );
  }

  const listEmpty = isLoading ? (
    <Skeleton label="Loading products" style={styles.skeletonGrid}>
      {[0, 1, 2, 3].map((key) => (
        <ProductCardSkeleton key={key} width={columnWidth} cardRadius={12} />
      ))}
    </Skeleton>
  ) : error ? (
    <Message icon="cloud-offline-outline" title="Couldn’t load products" body="Check your connection and try again." action="Try again" onAction={() => {
      setIsLoading(true);
      void loadFirstPage(sort).finally(() => setIsLoading(false));
    }} />
  ) : (
    <Message icon="shirt-outline" title="Nothing here yet" body="New styles are on their way. Check back soon." />
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background.default }]}>
      <StatusBar style="light" />
      <FlatList
        // Changing columns needs a fresh list.
        key={layout}
        data={isLoading || error ? [] : products}
        keyExtractor={(item) => item.id}
        numColumns={layout === 'grid' ? 2 : 1}
        columnWrapperStyle={layout === 'grid' ? styles.gridRow : undefined}
        ListHeaderComponent={header}
        ListEmptyComponent={listEmpty}
        ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footerSpinner} color={colors.store.accent} /> : null}
        renderItem={({ item }) => (
          <View style={layout === 'list' ? styles.listItem : undefined}>
            <StoreProductCard product={item} layout={layout} width={columnWidth} onPress={() => openProduct(item)} />
          </View>
        )}
        contentContainerStyle={[styles.content, { paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom + 32 }]}
        ItemSeparatorComponent={() => <View style={{ height: GRID_GAP }} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.store.accent} colors={[colors.store.accent]} />
        }
      />
    </View>
  );
}

/** Error or empty message: what happened, what to do next, one action. */
function Message({ icon, title, body, action, onAction }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.message}>
      <Ionicons name={icon} size={28} color={colors.icon.tertiary} />
      <Text style={[styles.messageTitle, { color: colors.text.primary }]}>{title}</Text>
      <Text style={[styles.messageBody, { color: colors.text.secondary }]}>{body}</Text>
      {action && onAction ? <Button title={action} variant="outline" size="md" onPress={onAction} style={styles.messageAction} /> : null}
    </View>
  );
}

/** Store Profile tab: the store's real policies, until a full profile exists. */
function StoreProfile() {
  const { colors } = useAppTheme();
  const rows = [
    { icon: 'cube-outline', title: 'Shipping', body: SHIPPING_NOTE },
    { icon: 'refresh-outline', title: 'Returns & exchanges', body: `${RETURNS_NOTE} ${RETURNS_DETAIL}` },
    { icon: 'receipt-outline', title: 'Order status', body: ORDER_STATUS_NOTE },
  ] as const;
  return (
    <View style={styles.profile}>
      {rows.map((row) => (
        <View key={row.title} style={[styles.profileRow, { borderColor: colors.store.divider }]}>
          <Ionicons name={row.icon} size={22} color={colors.store.accent} />
          <View style={styles.profileText}>
            <Text style={[styles.profileTitle, { color: colors.store.ink }]}>{row.title}</Text>
            <Text style={[styles.profileBody, { color: colors.store.body }]}>{row.body}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center' },

  // Room above for the photos that overflow the cards, and below for their shadow.
  saleRail: { gap: SALE_CARD_GAP, paddingHorizontal: STORE_GUTTER, paddingTop: 36, paddingBottom: 24 },
  saleRailSpacer: { height: 16 },

  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: STORE_GUTTER,
    paddingRight: STORE_GUTTER - 10,
    marginBottom: 8,
  },
  sortButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  sortText: { ...font('regular'), fontSize: 15, lineHeight: 20 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  gridRow: { gap: GRID_GAP, paddingHorizontal: STORE_GUTTER },
  listItem: { paddingHorizontal: STORE_GUTTER },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, paddingHorizontal: STORE_GUTTER },
  footerSpinner: { marginVertical: 24 },

  message: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: STORE_GUTTER },
  messageTitle: { ...typography.titleSmall, marginTop: 10, textAlign: 'center' },
  messageBody: { ...typography.bodySmall, marginTop: 4, textAlign: 'center', maxWidth: 280 },
  messageAction: { marginTop: 16 },

  profile: { paddingHorizontal: STORE_GUTTER, paddingTop: 24 },
  profileRow: { flexDirection: 'row', gap: 14, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  profileText: { flex: 1, gap: 4 },
  profileTitle: { ...font('semibold'), fontSize: 15, lineHeight: 20 },
  profileBody: { ...typography.bodySmall },
});
