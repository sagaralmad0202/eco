import { useFocusEffect, useRouter, useScrollToTop } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Toast } from '@ant-design/react-native';

import { EditorialMenu } from '@/components/home/editorial/editorial-menu';
import { BrandStory } from '@/components/home/editorial/brand-story';
import { BrandRow } from '@/components/home/editorial/brand-row';
import { CollectionBanners, MoodBanner } from '@/components/home/editorial/collection-banners';
import { EditorialFooter } from '@/components/home/editorial/editorial-footer';
import { EditorialHeader } from '@/components/home/editorial/editorial-header';
import { FollowUs } from '@/components/home/editorial/follow-us';
import { HeroBanner } from '@/components/home/editorial/hero-banner';
import { JustForYou } from '@/components/home/editorial/just-for-you';
import { NewArrivals, type ArrivalTab } from '@/components/home/editorial/new-arrivals';
import { MAX_CONTENT_WIDTH, useEditorialLayout } from '@/components/home/editorial/primitives';
import { TrendingTags } from '@/components/home/editorial/trending-tags';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { productsApi, type CardProduct, type CategoryNode } from '@/services/products-api';
import { MONTH_NAMES } from '@/constants/months';
import { useAppTheme } from '@/theme';
import { prefetchProductImage } from '@/utils/sized-image';
import { useOpenSearch } from '@/hooks/use-open-search';

/**
 * Home, after the HiFashion kit's "Home page" frame (Figma, CC BY 4.0; credited in the footer).
 * Everything shoppable comes from the catalogue API: department tabs, new arrivals, picks,
 * brands and trending tags. Every size scales with the window width (see useEditorialLayout).
 *
 * The previous Home (UIPro design) is saved at eco/local/backups/index.before-hifashion-2026-12-22.tsx.
 */

const ARRIVALS_PER_TAB = 4;
const PICKS = 8;
const MAX_TAGS = 7;

/** New arrivals for a department; the newest styles when the collection has none there. */
async function fetchArrivals(slug: string): Promise<CardProduct[]> {
  const category = slug === 'all' ? undefined : slug;
  const res = await productsApi.list({ collection: 'new-arrivals', category, sort: 'newest', limit: ARRIVALS_PER_TAB });
  if (res.items.length) return res.items;
  return (await productsApi.list({ category, sort: 'newest', limit: ARRIVALS_PER_TAB })).items;
}

/** Featured styles, or the newest ones when fewer than three are featured. */
async function fetchPicks(): Promise<CardProduct[]> {
  const res = await productsApi.list({ featured: true, limit: PICKS });
  if (res.items.length >= 3) return res.items;
  return productsApi.listNewest(PICKS);
}

export default function HomeScreen() {
  const router = useRouter();
  const openSearch = useOpenSearch();
  const { colors, isDark } = useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const { s, width } = useEditorialLayout();
  const { cartCount } = useCart();
  const { user, isAuthenticated, isLoading: isAuthLoading, logout } = useAuth();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [departments, setDepartments] = useState<CategoryNode[]>([]);
  const [activeTab, setActiveTab] = useState('all');
  const [arrivals, setArrivals] = useState<CardProduct[]>([]);
  const [arrivalsLoading, setArrivalsLoading] = useState(true);
  const [arrivalsError, setArrivalsError] = useState(false);
  const [arrivalsAttempt, setArrivalsAttempt] = useState(0);
  const [picks, setPicks] = useState<CardProduct[]>([]);
  const [picksLoading, setPicksLoading] = useState(true);
  const [brands, setBrands] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  // Tapping the Home tab while on Home scrolls back to the top.
  useScrollToTop(scrollRef);

  // Departments, picks, brands and tags in one round; each section survives the others failing.
  const loadPage = useCallback(async () => {
    const [treeRes, picksRes, facetsRes] = await Promise.allSettled([
      productsApi.listCategoryTree(),
      fetchPicks(),
      productsApi.facets(),
    ]);
    if (treeRes.status === 'fulfilled') setDepartments(treeRes.value);
    if (picksRes.status === 'fulfilled') setPicks(picksRes.value);
    if (facetsRes.status === 'fulfilled') {
      const facets = facetsRes.value;
      setBrands((facets.brands ?? []).filter((b) => b.count > 0).map((b) => b.value));
      setTags(
        [...(facets.occasions ?? []), ...(facets.patterns ?? [])]
          .filter((t) => t.count > 0)
          .sort((a, b) => b.count - a.count)
          .slice(0, MAX_TAGS)
          .map((t) => t.value),
      );
    }
    setPicksLoading(false);
  }, []);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  // Only the latest tab's answer is shown, so tapping quickly through the tabs can't leave
  // another department's products on screen.
  useEffect(() => {
    let current = true;
    setArrivalsLoading(true);
    setArrivalsError(false);
    fetchArrivals(activeTab)
      .then((items) => {
        if (current) setArrivals(items);
      })
      .catch(() => {
        if (current) setArrivalsError(true);
      })
      .finally(() => {
        if (current) setArrivalsLoading(false);
      });
    return () => {
      current = false;
    };
  }, [activeTab, arrivalsAttempt]);

  // Leaving Home (a tab press, a deep link) closes the menu.
  useFocusEffect(useCallback(() => () => setIsMenuOpen(false), []));

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.allSettled([
      loadPage(),
      fetchArrivals(activeTab).then((items) => {
        setArrivals(items);
        setArrivalsError(false);
      }),
    ]);
    setIsRefreshing(false);
  };

  const tabs: ArrivalTab[] = useMemo(
    () => [{ slug: 'all', name: 'All' }, ...departments.map(({ slug, name }) => ({ slug, name }))],
    [departments],
  );

  const openProduct = (product: CardProduct) => {
    prefetchProductImage(product.image);
    router.push(`/product/${product.slug || product.id}` as any);
  };

  const openShop = (params: Record<string, string>) => router.push({ pathname: '/shop', params });
  // `searchAt` makes Shop apply the search even when it's the same words as last time.
  const searchShop = (term: string) => openShop({ search: term, category: 'all', searchAt: String(Date.now()) });

  const openBag = () => {
    if (isAuthLoading) {
      Toast.info('Please wait while we check your sign-in status', 1.5);
      return;
    }
    if (!isAuthenticated) {
      Toast.info('Please sign in to view your bag', 1.5);
      router.push('/login');
      return;
    }
    router.push('/bag');
  };

  const now = new Date();
  // Follow Us shows styles not already in New Arrival, from the end of the picks the carousel
  // leads with; with fewer than two left, the section hides itself.
  const shownAbove = new Set(arrivals.map((p) => p.id));
  const followTiles = picks.filter((p) => !shownAbove.has(p.id)).slice(-4);

  return (
    <View style={[styles.screen, { backgroundColor: colors.editorial.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <EditorialHeader cartCount={cartCount} onOpenMenu={() => setIsMenuOpen(true)} onSearch={openSearch} onOpenBag={openBag} />

      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.editorial.muted} colors={[colors.editorial.ink]} />
        }
      >
        {/* The kit's 375 × 600 on phones; only wide windows (tablets, landscape) hold it to the screen. */}
        <HeroBanner onExplore={() => openShop({ category: 'all' })} maxHeight={width > 500 ? Math.max(420, windowHeight * 0.85) : Infinity} />

        <View style={{ height: s(27) }} />
        <NewArrivals
          tabs={tabs}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          products={arrivals}
          loading={arrivalsLoading}
          error={arrivalsError}
          onRetry={() => setArrivalsAttempt((n) => n + 1)}
          onOpenProduct={openProduct}
          onExploreMore={() => openShop({ collection: 'new-arrivals', category: activeTab })}
        />

        <View style={{ height: s(22) }} />
        <BrandRow brands={brands} onOpenBrand={searchShop} />

        <View style={{ height: s(47) }} />
        <CollectionBanners
          wide={{
            key: 'month',
            title: MONTH_NAMES[now.getMonth()],
            numeral: String(now.getMonth() + 1),
            onPress: () => router.push('/lookbook'),
          }}
          portrait={{ key: 'festive', title: 'Festive', onPress: () => searchShop('festive') }}
        />

        <View style={{ height: s(32) }} />
        <MoodBanner />

        <View style={{ height: s(49) }} />
        <JustForYou products={picks} loading={picksLoading} onOpenProduct={openProduct} />

        <View style={{ height: s(38) }} />
        <TrendingTags tags={tags} onOpenTag={searchShop} />

        <View style={{ height: s(22) }} />
        <BrandStory />
        <View style={{ height: s(17) }} />

        <FollowUs products={followTiles} onOpenProduct={openProduct} />

        <View style={{ height: s(18) }} />
        <EditorialFooter />
      </ScrollView>

      <EditorialMenu
        visible={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        departments={departments}
        isAuthenticated={isAuthenticated}
        user={user}
        onLogout={() => void logout()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
});
