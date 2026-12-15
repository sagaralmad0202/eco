import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  View,
  Image,
  Keyboard,
  Platform,
  ScrollView,
  useWindowDimensions,
  RefreshControl,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, useScrollToTop } from 'expo-router';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import { QuickAddButton, quickAddCompact } from '@/components/product/QuickAddButton';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { HeartButton } from '@/components/ui/heart-button';
import { NavMenu } from '@/components/home/nav-menu';
import { IconButton } from '@/components/ui/icon-button';
import { FadeImage } from '@/components/ui/fade-image';
import { Float, Reveal as FadeInSection } from '@/components/ui/motion';
import { ProductCardSkeleton, Skeleton } from '@/components/ui/skeleton';
import { PressableScale } from '@/components/ui/pressable';
import { Touchable } from '@/components/ui/touchable';
import { font, haptics, palette, pressScale, shape, typography, useAppTheme } from '@/theme';
import { productsApi, type CardProduct, type CategoryNode } from '@/services/products-api';
import { wishlistApi } from '@/services/wishlist-api';
import { ColorDot } from '@/components/ui/color-dot';
import {
  Card as AntCard,
  Badge as AntBadge,
  InputItem as AntInputItem,
  Toast,
} from '@ant-design/react-native';

// Card.Body renders children, but the installed package omits them from its declaration.
const AntCardBody = AntCard.Body as React.ComponentType<
  React.PropsWithChildren<React.ComponentProps<typeof AntCard.Body>>
>;

const SPECIAL_OFFER_POINTS = [
  { id: '01', label: 'Savings combos' },
  { id: '02', label: 'Freeship' },
  { id: '03', label: 'Premium magazines' },
];

/** Page margin. Horizontal rails run past it to the screen edge. */
const PAGE_MARGIN = 20;
/** Space between the two favourites columns. */
const FAVOURITES_GAP = 16;
/** Horizontal padding inside product cards. */
const CARD_PADDING = 12;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Space kept between the offers email field and the top of the keyboard. */
const KEYBOARD_GAP = 16;

/** A section's error or empty message (DESIGN.md §7.3): what happened, what to do next, one action. */
function SectionMessage({
  icon,
  title,
  body,
  action,
  onAction,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.message, { backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
      <Ionicons name={icon} size={28} color={colors.icon.tertiary} />
      <Text style={[styles.messageTitle, { color: colors.text.primary }]}>{title}</Text>
      <Text style={[styles.messageBody, { color: colors.text.secondary }]}>{body}</Text>
      {action && onAction ? (
        <Button title={action} variant="outline" size="md" onPress={onAction} style={styles.messageAction} />
      ) : null}
    </View>
  );
}

/** Product photo; a quiet garment icon stands in while there is none or it fails. */
function ProductImage({ imageUrl, style }: { imageUrl?: string; style?: any }) {
  const { colors } = useAppTheme();
  const [loadError, setLoadError] = useState(false);
  useEffect(() => setLoadError(false), [imageUrl]);
  if (!imageUrl || loadError) {
    return (
      <View style={[style, styles.photoFallback]} accessible={false}>
        <Ionicons name="shirt-outline" size={28} color={colors.icon.tertiary} />
      </View>
    );
  }
  return <FadeImage source={{ uri: imageUrl }} style={style} resizeMode="cover" onError={() => setLoadError(true)} />;
}

// Clean card component with consistent native touch feedback
function PressableCard({ children, style, onPress }: any) {
  if (!onPress) return <View style={style}>{children}</View>;

  return (
    <Touchable
      accessibilityRole="button"
      activeOpacity={0.88}
      onPress={onPress}
      style={style}
    >
      {children}
    </Touchable>
  );
}

function TwoColumnGrid({
  children,
  columnGap,
  rowGap,
}: {
  children: React.ReactElement[];
  columnGap: number;
  rowGap: number;
}) {
  const rows = [];
  // Flex shares each row's measured space, including at fractional device widths.
  for (let index = 0; index < children.length; index += 2) {
    const first = children[index];
    const second = children[index + 1];
    rows.push(
      <View key={first.key} style={[styles.gridRow, { columnGap }]}>
        {first}
        {second ?? <View style={styles.gridCell} />}
      </View>,
    );
  }

  return <View style={{ rowGap }}>{rows}</View>;
}

/** "See all →" link in section headers. */
function SeeAllLink({ onPress }: { onPress: () => void }) {
  const { colors, hitSlop } = useAppTheme();
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel="See all products"
      hitSlop={hitSlop}
      onPress={onPress}
      pressedOpacity={0.6}
      style={styles.seeAllBtn}
    >
      <View style={styles.seeAllInner}>
        <Text style={[styles.seeAllText, { color: colors.text.primary }]}>See all</Text>
        <Ionicons name="arrow-forward" size={14} color={colors.icon.primary} />
      </View>
    </PressableScale>
  );
}

/** Saving tag ("−25%") on product imagery. */
function ProductTag({ tag }: { tag: string }) {
  const { colors } = useAppTheme();
  const hot = tag.startsWith('−');
  return (
    <View
      style={[
        styles.badge,
        hot
          ? { backgroundColor: colors.status.danger.surface, borderColor: colors.status.danger.border }
          : { backgroundColor: colors.surface.default, borderColor: colors.border.subtle },
      ]}
    >
      <Text style={[styles.badgeText, { color: hot ? colors.status.danger.text : colors.text.primary }]}>{tag}</Text>
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const contentWidth = Math.min(windowWidth, 720);
  // Two new arrivals across (as wide as a favourites card), with the next one peeking in from the
  // screen edge so the rail reads as scrollable.
  const arrivalCardWidth = Math.min(194, (contentWidth - 56) / 2);
  const favouriteCellWidth = (contentWidth - PAGE_MARGIN * 2 - FAVOURITES_GAP) / 2;
  // Cards too narrow for the price and the "+ Add" pill side by side (iPhone SE and mini, 360 dp
  // Android phones) get the round "+" instead, so prices never wrap.
  const compactArrivals = quickAddCompact(arrivalCardWidth, CARD_PADDING);
  const compactFavourites = quickAddCompact(favouriteCellWidth, CARD_PADDING);
  const { colors, elevation, isDark } = useAppTheme();
  const isLight = !isDark;
  // Ant Design tokens come from the design system (see src/theme/antd.ts).
  const ui = useStorefrontTheme();
  // Numbered perks in the offer card: tinted tags that keep AA contrast in both schemes.
  const offerPointColors = [
    { color: colors.accent.default, bg: colors.accent.subtle },
    { color: colors.status.success.text, bg: colors.status.success.surface },
    { color: colors.status.info.text, bg: colors.status.info.surface },
  ];
  const { cartCount } = useCart();
  const { user, isAuthenticated, isLoading: isAuthLoading, logout } = useAuth();

  // Department slug for "Find your favourites"; 'all' for everything.
  const [activeCategory, setActiveCategory] = useState('all');
  const [email, setEmail] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  // Home search: what's typed here opens in Shop.
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  // Product ids in the shopper's wishlist, so every heart shows its real state.
  const [likedItems, setLikedItems] = useState<Record<string, boolean>>({});
  // Hearts waiting on the server: further taps on them are ignored until it answers.
  const pendingLikes = useRef(new Set<string>());
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const [newArrivals, setNewArrivals] = useState<CardProduct[]>([]);
  const [favorites, setFavorites] = useState<CardProduct[]>([]);
  const [departments, setDepartments] = useState<CategoryNode[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [favoritesError, setFavoritesError] = useState(false);
  const [favoritesAttempt, setFavoritesAttempt] = useState(0);
  const [arrivalsError, setArrivalsError] = useState(false);
  // Product rows show skeletons from the first frame until the catalogue answers.
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // New arrivals are the newest published styles; if none were published
  // recently, the rail still shows the latest ones.
  const loadHome = useCallback(async () => {
    const [newestRes, treeRes] = await Promise.allSettled([
      productsApi.list({ collection: 'new-arrivals', sort: 'newest', limit: 10 })
        .then((res) => (res.items.length ? res.items : productsApi.listNewest(10))),
      productsApi.listCategoryTree(),
    ]);
    if (newestRes.status === 'fulfilled') {
      setNewArrivals(newestRes.value);
      setArrivalsError(false);
    } else {
      setArrivalsError(true);
    }
    if (treeRes.status === 'fulfilled') setDepartments(treeRes.value);
  }, []);

  const loadFavorites = useCallback(async (slug: string) => {
    const res = await productsApi.list({ category: slug === 'all' ? undefined : slug, sort: 'newest', limit: 8 });
    return res.items;
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadHome().finally(() => { if (mounted) setIsLoading(false); });
    return () => { mounted = false; };
  }, [loadHome]);

  // The favourites grid asks the server for the chosen department. Only the latest answer is
  // shown, so tapping through the chips quickly can't leave another department's products up.
  useEffect(() => {
    let current = true;
    setFavoritesLoading(true);
    setFavoritesError(false);
    loadFavorites(activeCategory)
      .then((items) => { if (current) setFavorites(items); })
      .catch((err) => {
        console.warn('Failed to load favourites:', err);
        if (current) setFavoritesError(true);
      })
      .finally(() => { if (current) setFavoritesLoading(false); });
    return () => { current = false; };
  }, [activeCategory, loadFavorites, favoritesAttempt]);

  // Hearts show what's really in the wishlist, read again whenever Home comes back into view
  // (it may have changed on a product page or in the Wishlist tab).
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
      if (!isAuthLoading) void loadWishlist();
    }, [isAuthLoading, loadWishlist]),
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    const [, favouritesRes] = await Promise.allSettled([loadHome(), loadFavorites(activeCategory), loadWishlist()]);
    if (favouritesRes.status === 'fulfilled') {
      setFavorites(favouritesRes.value);
      setFavoritesError(false);
    }
    setIsRefreshing(false);
  };

  const retryArrivals = async () => {
    setIsLoading(true);
    await loadHome();
    setIsLoading(false);
  };

  // Either "Try again" reloads every section that failed, so one tap brings the page back.
  const retryFailed = () => {
    if (arrivalsError) void retryArrivals();
    if (favoritesError) setFavoritesAttempt((attempt) => attempt + 1);
  };

  const displayedFavorites = favorites;
  const favouriteChips = [{ id: 'all', name: 'All', slug: 'all' }, ...departments];

  const toggleLike = async (product: CardProduct) => {
    if (isAuthLoading || pendingLikes.current.has(product.id)) return;
    if (!isAuthenticated) {
      Toast.info('Please log in to add items to your wishlist', 2);
      router.push('/login');
      return;
    }
    const wasLiked = !!likedItems[product.id];
    pendingLikes.current.add(product.id);
    // The heart answers at once and goes back if the server says no.
    setLikedItems((prev) => ({ ...prev, [product.id]: !wasLiked }));
    try {
      const res = await wishlistApi.toggle(product.id);
      const added = res.action === 'added';
      setLikedItems((prev) => ({ ...prev, [product.id]: added }));
      Toast.success(added ? 'Added to wishlist' : 'Removed from wishlist', 1.5);
    } catch {
      setLikedItems((prev) => ({ ...prev, [product.id]: wasLiked }));
      haptics.error();
      Toast.fail('Could not update wishlist', 1.5);
    } finally {
      pendingLikes.current.delete(product.id);
    }
  };

  // Search on the keyboard opens Shop with the matches from every department. `searchAt` makes
  // Shop apply it even when it's the same words as last time (after they cleared it there).
  const runSearch = () => {
    const term = query.trim();
    if (!term) return;
    Keyboard.dismiss();
    haptics.selection();
    router.push({ pathname: '/shop', params: { search: term, category: 'all', searchAt: String(Date.now()) } });
    setQuery('');
  };

  // Offers email: checked before it's accepted; Send on the keyboard submits too.
  const subscribe = () => {
    const value = email.trim();
    if (!value || !EMAIL_PATTERN.test(value)) {
      haptics.warning();
      setEmailError(value ? 'Enter a valid email address, like name@example.com.' : 'Enter your email address.');
      return;
    }
    Keyboard.dismiss();
    setEmail('');
    setEmailError(null);
    haptics.success();
    Toast.success('Subscribed to special offers!', 2);
  };

  // Tapping the Home tab while on Home scrolls back to the top.
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const scrollY = useRef(0);
  const emailBlockRef = useRef<View>(null);
  const emailFocusedRef = useRef(false);

  // When the keyboard opens for the offers email, lift the field to just above it: on every
  // phone size, and on edge-to-edge Android where the window doesn't resize for the keyboard.
  useEffect(() => {
    const event = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const subscription = Keyboard.addListener(event, (e) => {
      if (!emailFocusedRef.current) return;
      const keyboardTop = e.endCoordinates.screenY;
      emailBlockRef.current?.measureInWindow((_x, y, _width, height) => {
        const overlap = y + height + KEYBOARD_GAP - keyboardTop;
        if (overlap > 0) scrollRef.current?.scrollTo({ y: scrollY.current + overlap, animated: true });
      });
    });
    return () => subscription.remove();
  }, []);

  const showArrivals = isLoading || arrivalsError || newArrivals.length > 0;
  const activeDepartment = favouriteChips.find((chip) => chip.slug === activeCategory);

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, { backgroundColor: colors.background.default }]}
    >
      <StatusBar style={isLight ? 'dark' : 'light'} />

      {/* ─── Header ──────────────────────────────────────── */}
      <View style={[styles.header, { backgroundColor: colors.background.default, borderBottomColor: colors.border.subtle }]}>
        <View style={styles.headerLeft}>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            style={styles.headerBtn}
            activeOpacity={0.7}
            onPress={() => setIsMenuOpen(true)}
          >
            <Ionicons name="menu" size={22} color={colors.text.primary} />
          </Touchable>

          <View style={styles.logoContainer}>
            <Text maxFontSizeMultiplier={1} style={[styles.logoText, { color: colors.text.primary }]}>eco</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Open bag"
            onPress={() => {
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
            }}
            style={styles.headerIconBtn}
            activeOpacity={0.7}
          >
            <AntBadge dot={cartCount > 0}>
              <Ionicons name="bag-handle-outline" size={22} color={colors.text.primary} />
            </AntBadge>
          </Touchable>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            onPress={() => router.push(isAuthenticated ? '/profile' : '/login')}
            style={styles.headerIconBtn}
            activeOpacity={0.7}
          >
            <Ionicons name="person-outline" size={22} color={colors.text.primary} />
          </Touchable>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: colors.background.default }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.text.primary}
            colors={[colors.action.primary]}
            progressBackgroundColor={colors.surface.raised}
          />
        }
      >

        {/* ─── Search (same field as Shop's) ───────────────── */}
        <View style={styles.searchArea}>
          <View
            style={[
              styles.searchFrame,
              {
                borderColor: searchFocused ? colors.border.focus : colors.border.control,
                backgroundColor: colors.surface.default,
              },
            ]}
          >
            <AntInputItem
              last
              clear
              labelNumber={1.4}
              accessibilityLabel="Search clothing"
              placeholder="Search clothing"
              placeholderTextColor={colors.text.tertiary}
              value={query}
              onChange={setQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              enablesReturnKeyAutomatically
              onSubmitEditing={runSearch}
              styles={{
                container: styles.searchInputContainer,
                input: { color: colors.text.primary, fontSize: typography.bodyLarge.fontSize },
              }}
            >
              <Ionicons name="search-outline" size={20} color={colors.icon.secondary} />
            </AntInputItem>
          </View>
        </View>

        {/* ─── Hero Banner ─────────────────────────────────── */}
        <FadeInSection delay={0}>
          <PressableCard style={styles.heroBanner}>
            <View style={[styles.heroGradient, { backgroundColor: colors.surface.sand }]}>
              <View style={styles.heroTextContainer}>
                <Text style={[styles.heroEyebrow, { color: colors.text.secondary }]}>New in women’s clothing</Text>
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[styles.heroTitle, { color: colors.text.primary, width: Math.min(190, contentWidth * 0.46) }]}>Tops & shirts for every day.</Text>
                <Button
                  title="Shop tops"
                  accessibilityLabel="Shop women’s tops and shirts"
                  size="md"
                  icon="arrow-forward"
                  iconPosition="trailing"
                  onPress={() => router.push({ pathname: '/shop', params: { category: 'women-tops-shirts' } })}
                />
              </View>
              {/* The hero drifts slowly, so the first screen feels alive without asking for attention. */}
              <Float style={styles.heroFloat} distance={HERO_DRIFT}>
                <Image source={require('@/assets/images/hero-right-4.webp')} style={[styles.heroImg, { width: Math.min(184, contentWidth * 0.42) }]} resizeMode="contain" accessible={false} />
              </Float>
            </View>
          </PressableCard>
        </FadeInSection>

        {/* ─── How it Works ────────────────────────────────── */}
        <FadeInSection delay={100} style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text.primary }]}>How it works</Text>
            <Text style={[styles.sectionSub, { color: colors.text.secondary }]}>A quick guide to your first order.</Text>
          </View>

          <TwoColumnGrid columnGap={12} rowGap={12}>
            {[
              { img: require('@/assets/images/HIW1img.webp'), title: 'Browse & discover', desc: 'Use filters to find the right item.' },
              { img: require('@/assets/images/HIW2img.webp'), title: 'Add to bag', desc: 'Choose your options, then add to bag.' },
              { img: require('@/assets/images/HIW3img.webp'), title: 'On its way', desc: 'We confirm your order before dispatch.' },
              { img: require('@/assets/images/HIW4img.webp'), title: 'All yours', desc: 'Unpack your order. You’re all set.' },
            ].map((item, index) => (
              <AntCard key={item.title} style={[styles.gridCell, styles.hiwCard, elevation.xs, { borderRadius: ui.radius_md, borderColor: colors.border.default, backgroundColor: colors.surface.default }]}>
                <AntCardBody style={styles.hiwCardBody}>
                  <View style={styles.hiwCardTop}>
                    <View style={[styles.hiwImgWrap, isDark && { backgroundColor: palette.white }]}>
                      <Image source={item.img} style={styles.hiwImg} resizeMode="contain" accessible={false} />
                    </View>
                    <View
                      accessible
                      accessibilityRole="text"
                      accessibilityLabel={`Step ${index + 1} of 4`}
                      style={[styles.stepPill, { backgroundColor: colors.surface.muted }]}
                    >
                      <Text maxFontSizeMultiplier={1.4} style={[styles.stepPillText, { color: colors.text.secondary }]}>
                        {String(index + 1).padStart(2, '0')}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.hiwCardTitle, { color: colors.text.primary }]}>{item.title}</Text>
                  <Text style={[styles.hiwCardDesc, { color: colors.text.secondary }]}>{item.desc}</Text>
                </AntCardBody>
              </AntCard>
            ))}
          </TwoColumnGrid>
        </FadeInSection>

        {/* ─── New Arrivals ────────────────────────────────── */}
        {showArrivals ? (
        <FadeInSection delay={200} style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text.primary }]}>New arrivals</Text>
            </View>
            <SeeAllLink onPress={() => router.push({ pathname: '/shop', params: { collection: 'new-arrivals' } })} />
          </View>

          {!isLoading && arrivalsError && newArrivals.length === 0 ? (
            <SectionMessage
              icon="cloud-offline-outline"
              title="Couldn’t load new arrivals"
              body="Check your connection and try again."
              action="Try again"
              onAction={retryFailed}
            />
          ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.railBleed}
            contentContainerStyle={styles.railContent}
            scrollEnabled={!isLoading}
          >
            {isLoading ? (
              <Skeleton label="Loading new arrivals" style={styles.skeletonRow}>
                {[0, 1, 2].map((key) => (
                  <ProductCardSkeleton key={key} width={arrivalCardWidth} imageAspectRatio={3 / 4} cardRadius={ui.radius_md} />
                ))}
              </Skeleton>
            ) : newArrivals.map((item) => (
              <AntCard
                key={item.id}
                style={[styles.miniCard, { width: arrivalCardWidth, backgroundColor: colors.surface.default, borderColor: colors.border.default, borderRadius: ui.radius_md }]}
              >
                <AntCardBody style={styles.productCardBody}>
                  <PressableScale
                    scaleTo={pressScale.card}
                    accessibilityLabel={`View ${item.name}`}
                    onPress={() => router.push(`/product/${item.slug || item.id}` as any)}
                  >
                    <View style={[styles.miniCardImgWrap, { backgroundColor: colors.surface.muted }]}>
                      <ProductImage imageUrl={item.image} style={styles.miniCardImg} />
                      {item.tag && <ProductTag tag={item.tag} />}
                    </View>
                    <View style={styles.miniCardBody}>
                      {/* Color swatches */}
                      <View style={styles.colorSwatches}>
                        {item.colors.map((c, i) => <ColorDot key={i} color={c} />)}
                      </View>
                      <Text style={[styles.miniCardName, { color: colors.text.primary }]} numberOfLines={1}>{item.name}</Text>
                    </View>
                  </PressableScale>
                  <View style={styles.miniCardFooter}>
                    <View style={styles.miniCardPrices}>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.miniCardPrice, { color: colors.text.primary }]}>{item.price}</Text>
                      {item.oldPrice && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.miniCardOldPrice, { color: colors.text.tertiary }]}>{item.oldPrice}</Text>}
                    </View>
                    <QuickAddButton product={item} compact={compactArrivals} />
                  </View>
                </AntCardBody>
              </AntCard>
            ))}
          </ScrollView>
          )}
        </FadeInSection>
        ) : null}

        {/* ─── Special Offer ───────────────────────────────── */}
        <FadeInSection delay={300}>
          <View style={[styles.specialContainer, { backgroundColor: colors.background.canvas, borderColor: colors.border.subtle }]}>
            <View style={styles.specialContent}>
              <Text style={[styles.specialTitle, { color: colors.text.primary }]}>Don't miss out on{'\n'}special offers.</Text>
              <Text style={[styles.specialDesc, { color: colors.text.secondary }]}>Register to receive news about the latest, savings combos, discount codes.</Text>

              <View style={styles.specialPointsList}>
                {SPECIAL_OFFER_POINTS.map((pt, index) => (
                  <View key={pt.id} style={styles.specialPointRow}>
                    <View style={[styles.specialPointBadge, { backgroundColor: offerPointColors[index].bg }]}>
                      <Text style={[styles.specialPointBadgeText, { color: offerPointColors[index].color }]}>{pt.id}</Text>
                    </View>
                    <Text style={[styles.specialPointText, { color: colors.text.secondary }]}>{pt.label}</Text>
                  </View>
                ))}
              </View>

              {/* Measured when the keyboard opens, so the field (and its error) stay above it. */}
              <View ref={emailBlockRef} collapsable={false}>
                <View style={styles.specialInputRow}>
                  <View
                    style={[
                      styles.specialInput,
                      {
                        backgroundColor: colors.surface.default,
                        borderColor: emailError
                          ? colors.status.danger.border
                          : emailFocused
                            ? colors.border.focus
                            : colors.border.control,
                      },
                    ]}
                  >
                    <AntInputItem
                      last
                      clear
                      accessibilityLabel="Your email address"
                      styles={{ container: styles.specialInputContainer, input: { ...typography.body, color: colors.text.primary } }}
                      placeholder="Your email address"
                      placeholderTextColor={colors.text.tertiary}
                      value={email}
                      onChange={(value) => {
                        setEmail(value);
                        if (emailError) setEmailError(null);
                      }}
                      onFocus={() => {
                        emailFocusedRef.current = true;
                        setEmailFocused(true);
                      }}
                      onBlur={() => {
                        emailFocusedRef.current = false;
                        setEmailFocused(false);
                      }}
                      type="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      textContentType="emailAddress"
                      returnKeyType="send"
                      onSubmitEditing={subscribe}
                    />
                  </View>
                  <IconButton
                    icon="arrow-forward"
                    accessibilityLabel="Subscribe to special offers"
                    variant="primary"
                    size="lg"
                    onPress={subscribe}
                  />
                </View>
                {emailError ? (
                  <Text
                    style={[styles.specialError, { color: colors.status.danger.text }]}
                    accessibilityLiveRegion="polite"
                  >
                    {emailError}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        </FadeInSection>

        {/* ─── Find Your Favourite ─────────────────────────── */}
        <FadeInSection delay={400} style={[styles.section, styles.favouritesSection]}>
          <View style={[styles.sectionHeaderRow, styles.favouritesHeader]}>
            <View style={styles.favouritesHeadingCopy}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text.primary }]}>Find your favourites</Text>
              <Text style={[styles.sectionSub, { color: colors.text.secondary }]}>Recommended for you</Text>
            </View>
            <SeeAllLink onPress={() => router.push({ pathname: '/shop', params: { category: activeCategory } })} />
          </View>

          {/* Department tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
            style={[styles.railBleed, styles.favouritesFilters]}
          >
            {favouriteChips.map((cat) => (
              <Chip
                key={cat.id}
                label={cat.name}
                selected={activeCategory === cat.slug}
                onPress={() => setActiveCategory(cat.slug)}
              />
            ))}
          </ScrollView>

          {isLoading || (favoritesLoading && favorites.length === 0) ? (
            <Skeleton label="Loading recommendations">
              <TwoColumnGrid columnGap={FAVOURITES_GAP} rowGap={24}>
                {[0, 1, 2, 3].map((key) => (
                  <ProductCardSkeleton key={key} width="auto" cardRadius={ui.radius_md} style={styles.gridCell} />
                ))}
              </TwoColumnGrid>
            </Skeleton>
          ) : favoritesError && favorites.length === 0 ? (
            <SectionMessage
              icon="cloud-offline-outline"
              title="Couldn’t load recommendations"
              body="Check your connection and try again."
              action="Try again"
              onAction={retryFailed}
            />
          ) : favorites.length === 0 ? (
            <SectionMessage
              icon="shirt-outline"
              title="Nothing here yet"
              body={
                activeCategory === 'all'
                  ? 'New styles are on their way. Check back soon.'
                  : `There’s nothing in ${activeDepartment?.name ?? 'this department'} yet.`
              }
              action={activeCategory === 'all' ? undefined : 'Show all products'}
              onAction={activeCategory === 'all' ? undefined : () => setActiveCategory('all')}
            />
          ) : (
          // The current products stay, dimmed, while another department loads.
          <View style={favoritesLoading ? styles.dimmed : undefined} accessibilityState={{ busy: favoritesLoading }}>
          <TwoColumnGrid columnGap={FAVOURITES_GAP} rowGap={24}>
            {displayedFavorites.map((item) => (
              <AntCard key={item.id} style={[styles.gridCell, styles.favCard, { borderRadius: ui.radius_md, borderColor: colors.border.default, backgroundColor: colors.surface.default }]}>
                <AntCardBody style={styles.productCardBody}>
                  <PressableScale
                    scaleTo={pressScale.card}
                    accessibilityLabel={`View ${item.name}`}
                    onPress={() => router.push(`/product/${item.slug || item.id}` as any)}
                  >
                    <View style={[styles.favCardImgWrap, { backgroundColor: colors.surface.muted }]}>
                      <ProductImage imageUrl={item.image} style={styles.favCardImg} />
                      {item.tag && <ProductTag tag={item.tag} />}
                      <HeartButton
                        active={!!likedItems[item.id]}
                        onToggle={() => void toggleLike(item)}
                        accessibilityLabel={`${likedItems[item.id] ? 'Remove' : 'Save'} ${item.name} ${likedItems[item.id] ? 'from' : 'to'} wishlist`}
                        style={styles.heartBtn}
                      />
                    </View>
                    <View style={styles.favCardBody}>
                      {/* Color swatches */}
                      <View style={styles.colorSwatches}>
                        {item.colors.map((c, i) => <ColorDot key={i} color={c} />)}
                      </View>
                      <Text style={[styles.favCardName, { color: colors.text.primary }]} numberOfLines={1}>{item.name}</Text>
                      <View style={styles.favCardSubRow}>
                        <Text style={[styles.favCardSub, { color: colors.text.secondary }]} numberOfLines={1}>{item.subtitle}</Text>
                        {!!item.rating && (
                          <View style={styles.favRating} accessible accessibilityLabel={`Rated ${item.rating} out of 5`}>
                            <Ionicons name="star" size={12} color={colors.commerce.rating} />
                            <Text style={[styles.ratingText, { color: colors.text.secondary }]}>{item.rating}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </PressableScale>
                  <View style={styles.favCardFooter}>
                    <View style={styles.favCardPrices}>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.favPriceText, { color: colors.text.primary }]}>{item.price}</Text>
                      {item.oldPrice && (
                        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.favOldPriceText, { color: colors.text.tertiary }]}>
                          {item.oldPrice}
                        </Text>
                      )}
                    </View>
                    <QuickAddButton product={item} compact={compactFavourites} />
                  </View>
                </AntCardBody>
              </AntCard>
            ))}
          </TwoColumnGrid>
          </View>
          )}
        </FadeInSection>

      </ScrollView>

      <NavMenu
        visible={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        departments={departments}
        isAuthenticated={isAuthenticated}
        user={user}
        onLogout={() => void logout()}
      />
    </SafeAreaView>
  );
}

/** How far the hero illustration drifts, in points. */
const HERO_DRIFT = 5;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },

  // ─── Header ────────────────────────────────────────
  header: {
    height: 60,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 8,
  },
  /** The "eco" wordmark: Poppins Bold, tightly tracked. */
  logoText: {
    ...font('bold'),
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.9,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },

  // ─── Scroll ────────────────────────────────────────
  scrollContent: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingBottom: 32,
  },

  /** New-arrival placeholders sit in a row, spaced like the real cards. */
  skeletonRow: {
    flexDirection: 'row',
    gap: 12,
  },

  // ─── Hero Banner ───────────────────────────────────
  // Same frame and field as Shop's search; the hero's 16 top margin is the gap below it.
  searchArea: {
    paddingHorizontal: PAGE_MARGIN,
    paddingTop: 16,
  },
  searchFrame: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: shape.input,
    overflow: 'hidden',
  },
  searchInputContainer: {
    height: 52,
    borderBottomWidth: 0,
    marginLeft: 0,
    paddingLeft: 16,
    paddingRight: 16,
  },
  heroBanner: {
    marginHorizontal: PAGE_MARGIN,
    marginTop: 16,
    borderRadius: 22,
    overflow: 'hidden',
  },
  heroGradient: {
    padding: 22,
    flexDirection: 'row',
    minHeight: 212,
  },
  heroTextContainer: {
    flex: 1,
    justifyContent: 'center',
    zIndex: 2,
  },
  heroEyebrow: {
    ...typography.micro,
    marginBottom: 10,
  },
  heroTitle: {
    ...typography.headline,
    marginBottom: 18,
  },
  /** Fills the hero so the drifting illustration keeps its original anchor (bottom right). */
  heroFloat: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1,
    pointerEvents: 'none',
  },
  heroImg: {
    position: 'absolute',
    right: -8,
    // Sits below the card edge by the drift distance, so the cropped figure never lifts off it.
    bottom: -HERO_DRIFT,
    height: 184,
    zIndex: 1,
  },

  // ─── Sections ──────────────────────────────────────
  // One rhythm between sections: 32 pt.
  section: {
    marginTop: 32,
    paddingHorizontal: PAGE_MARGIN,
  },
  sectionHeader: {
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  sectionTitle: {
    ...typography.titleLarge,
  },
  sectionSub: {
    ...typography.bodySmall,
    marginTop: 3,
  },
  seeAllBtn: {
    minHeight: 44,
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  seeAllInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  seeAllText: {
    ...typography.labelSmall,
    ...font('semibold'),
  },

  // ─── How It Works ──────────────────────────────────
  gridRow: {
    flexDirection: 'row',
  },
  gridCell: {
    flex: 1,
    minWidth: 0,
  },
  hiwCard: {
    borderWidth: 1,
    paddingBottom: 0,
  },
  hiwCardBody: {
    borderTopWidth: 0,
    paddingHorizontal: 16,
    paddingVertical: 16,
    minHeight: 176,
    alignItems: 'flex-start',
  },
  hiwCardTop: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  hiwImgWrap: {
    width: 60,
    height: 60,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiwImg: {
    width: '100%',
    height: '100%',
  },
  stepPill: {
    minWidth: 26,
    minHeight: 26,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepPillText: {
    ...typography.labelSmall,
  },
  hiwCardTitle: {
    ...typography.labelLarge,
    marginBottom: 6,
    textAlign: 'left',
  },
  hiwCardDesc: {
    ...typography.body,
    textAlign: 'left',
  },

  // ─── New Arrivals Cards ────────────────────────────
  // Horizontal rails run to the screen edge; the first item still lines up with the page margin.
  railBleed: {
    marginHorizontal: -PAGE_MARGIN,
  },
  railContent: {
    paddingHorizontal: PAGE_MARGIN,
    paddingBottom: 2,
    gap: 12,
  },
  miniCard: {
    overflow: 'hidden',
    borderWidth: 1,
    paddingBottom: 0,
  },
  productCardBody: {
    borderTopWidth: 0,
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  miniCardImgWrap: {
    width: '100%',
    aspectRatio: 3 / 4,
    position: 'relative',
  },
  miniCardImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  miniCardBody: {
    paddingHorizontal: CARD_PADDING,
    paddingTop: 14,
  },
  colorSwatches: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 8,
  },
  photoFallback: { alignItems: 'center', justifyContent: 'center' },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  miniCardName: {
    ...typography.label,
    ...font('semibold'),
  },
  miniCardFooter: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: CARD_PADDING,
    paddingVertical: 8,
  },
  miniCardPrices: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  miniCardPrice: {
    ...typography.priceSmall,
  },
  miniCardOldPrice: {
    ...typography.caption,
    textDecorationLine: 'line-through',
  },

  // ─── Badges ────────────────────────────────────────
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...typography.badge,
  },

  // ─── Special Offer ─────────────────────────────────
  specialContainer: {
    marginHorizontal: PAGE_MARGIN,
    marginTop: 32,
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  specialContent: {
    padding: 22,
  },
  specialTitle: {
    ...typography.headline,
    marginBottom: 8,
  },
  specialDesc: {
    ...typography.bodySmall,
    marginBottom: 14,
  },
  specialPointsList: {
    gap: 8,
    marginBottom: 18,
  },
  specialPointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  specialPointBadge: {
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 6,
  },
  specialPointBadgeText: {
    ...typography.labelSmall,
    ...font('bold'),
  },
  specialPointText: {
    ...typography.bodySmall,
    ...font('medium'),
  },
  specialInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  specialInput: {
    flex: 1,
    minHeight: 48,
    borderRadius: shape.input,
    borderWidth: 1,
    overflow: 'hidden',
  },
  specialInputContainer: {
    height: 48,
    marginLeft: 0,
    borderBottomWidth: 0,
    paddingLeft: 14,
    paddingRight: 14,
  },

  // ─── Categories & Tabs ─────────────────────────────
  categoryScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: PAGE_MARGIN,
    paddingVertical: 4,
    gap: 8,
  },

  // ─── Favourites Grid ───────────────────────────────
  favouritesSection: {
    marginTop: 32,
  },
  favouritesHeader: {
    marginBottom: 16,
  },
  favouritesHeadingCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  favouritesFilters: {
    marginBottom: 20,
  },
  favCard: {
    overflow: 'hidden',
    borderWidth: 1,
    marginBottom: 4,
    paddingBottom: 0,
  },
  favCardImgWrap: {
    width: '100%',
    aspectRatio: 1,
    position: 'relative',
  },
  favCardImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  heartBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  favCardBody: {
    paddingHorizontal: CARD_PADDING,
    paddingTop: 12,
    paddingBottom: 4,
  },
  favCardName: {
    ...typography.label,
    ...font('semibold'),
    marginBottom: 3,
  },
  favCardSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 4,
  },
  favCardSub: {
    flex: 1,
    ...typography.caption,
  },
  favCardFooter: {
    minHeight: 46,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: CARD_PADDING,
    paddingBottom: 10,
    gap: 8,
  },
  favCardPrices: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  favPriceText: {
    ...typography.priceSmall,
  },
  favOldPriceText: {
    ...typography.caption,
    textDecorationLine: 'line-through',
  },
  favRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    ...typography.labelSmall,
  },

  // ─── Section messages (error / empty) ──────────────
  message: {
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: shape.tile,
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  messageTitle: {
    ...typography.titleSmall,
    marginTop: 10,
    textAlign: 'center',
  },
  messageBody: {
    ...typography.bodySmall,
    marginTop: 4,
    textAlign: 'center',
    maxWidth: 280,
  },
  messageAction: {
    marginTop: 16,
  },
  dimmed: {
    opacity: 0.55,
  },
  specialError: {
    ...typography.caption,
    marginTop: 8,
  },

  // ─── FULL SCREEN NAVIGATION MODAL ──────────────────
});
