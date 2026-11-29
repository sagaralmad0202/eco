import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Image,
  ScrollView,
  useWindowDimensions,
  Platform,
  RefreshControl,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import { QuickAddButton } from '@/components/product/QuickAddButton';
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
import { productsApi, CardProduct, CategoryItem } from '@/services/products-api';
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

const LOCAL_ASSETS_MAP: Record<string, any> = {
  '1': require('@/assets/images/p1.webp'),
  '2': require('@/assets/images/p2.webp'),
  '3': require('@/assets/images/p3.webp'),
  '4': require('@/assets/images/p4.webp'),
  '5': require('@/assets/images/p5.webp'),
  '6': require('@/assets/images/p6.webp'),
  '7': require('@/assets/images/p7.webp'),
  '8': require('@/assets/images/p8.webp'),
  'leather-tote-bag': require('@/assets/images/p1.webp'),
  'silk-midi-dress': require('@/assets/images/p2.webp'),
  'denim-jacket': require('@/assets/images/p3.webp'),
  'cashmere-sweater': require('@/assets/images/p4.webp'),
  'linen-blazer': require('@/assets/images/p5.webp'),
  'velvet-skirt': require('@/assets/images/p6.webp'),
  'wool-trench-coat': require('@/assets/images/p7.webp'),
  'cotton-shirt': require('@/assets/images/p8.webp'),
  'sunrise-on-the-red-sand-dunes': require('@/assets/images/p7.webp'),
  'zara-lisboa-seoul': require('@/assets/images/p8.webp'),
  'quilted-chain-shoulder-bag': require('@/assets/images/p1.webp'),
  'designer-petite-mini-handbag': require('@/assets/images/p2.webp'),
  'active-utility-belt-bag': require('@/assets/images/p5.webp'),
  'drawstring-leather-bucket-bag': require('@/assets/images/p3.webp'),
};

const INITIAL_NEW_ARRIVALS: CardProduct[] = [
  { id: '1', slug: 'leather-tote-bag', name: 'Leather Tote Bag', price: '₹85.00', oldPrice: '₹99.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p1.webp', subtitle: 'Pink Yarrow', tag: 'New', colors: ['#000000', '#7B4214'], rating: '4.5', category: 'Bags', categorySlug: 'bags', inStock: true },
  { id: '2', slug: 'silk-midi-dress', name: 'Silk Midi Dress', price: '₹120.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p2.webp', subtitle: 'Emerald Green', tag: 'Hot 🔥', colors: ['#3B9668', '#060A82'], rating: '4.7', category: 'Women', categorySlug: 'women', inStock: true },
  { id: '3', slug: 'denim-jacket', name: 'Denim Jacket', price: '₹65.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p3.webp', subtitle: 'Light Blue', tag: 'New', colors: ['#ADD8E6', '#000000'], rating: '4.3', category: 'Jackets', categorySlug: 'jackets', inStock: true },
  { id: '4', slug: 'cashmere-sweater', name: 'Cashmere Sweater', price: '₹150.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p4.webp', subtitle: 'Cream', colors: ['#3B474E', '#FC9FAF'], rating: '4.8', category: 'Men', categorySlug: 'men', inStock: true },
  { id: '5', slug: 'linen-blazer', name: 'Linen Blazer', price: '₹95.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p5.webp', subtitle: 'Beige', tag: 'New', colors: ['#F5DEB3', '#808080'], rating: '4.4', category: 'Men', categorySlug: 'men', inStock: true },
  { id: '6', slug: 'velvet-skirt', name: 'Velvet Skirt', price: '₹55.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p6.webp', subtitle: 'Wine Red', tag: 'Hot 🔥', colors: ['#722F37', '#191970'], rating: '4.6', category: 'Women', categorySlug: 'women', inStock: true },
];

const INITIAL_FAVORITES: CardProduct[] = [
  { id: '1', slug: 'leather-tote-bag', name: 'Leather Tote Bag', price: '₹85.00', oldPrice: '₹99.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p1.webp', subtitle: 'Pink Yarrow', tag: 'New', colors: ['#000000', '#7B4214'], rating: '4.5', category: 'Bags', categorySlug: 'bags', inStock: true },
  { id: '2', slug: 'silk-midi-dress', name: 'Silk Midi Dress', price: '₹120.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p2.webp', subtitle: 'Emerald Green', tag: 'Hot 🔥', colors: ['#3B9668', '#060A82'], rating: '4.7', category: 'Women', categorySlug: 'women', inStock: true },
  { id: '4', slug: 'cashmere-sweater', name: 'Cashmere Sweater', price: '₹150.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p4.webp', subtitle: 'Cream', colors: ['#3B474E', '#FC9FAF'], rating: '4.8', category: 'Men', categorySlug: 'men', inStock: true },
  { id: '6', slug: 'velvet-skirt', name: 'Velvet Skirt', price: '₹55.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p6.webp', subtitle: 'Wine Red', tag: 'Hot 🔥', colors: ['#722F37', '#191970'], rating: '4.6', category: 'Women', categorySlug: 'women', inStock: true },
  { id: '7', slug: 'sunrise-on-the-red-sand-dunes', name: 'Sunrise On The Red Sand Dunes', price: '₹180.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p7.webp', subtitle: 'Eau de Parfum', tag: 'New', colors: ['#D4AF37', '#A0522D'], rating: '4.9', category: 'Fragrance', categorySlug: 'fragrance', inStock: true },
  { id: '8', slug: 'zara-lisboa-seoul', name: 'Zara Lisboa & Seoul', price: '₹45.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p8.webp', subtitle: 'Eau de Toilette', colors: ['#1E40AF', '#4B0082'], rating: '4.5', category: 'Fragrance', categorySlug: 'fragrance', inStock: true },
];

const INITIAL_CATEGORIES: CategoryItem[] = [
  { id: 'all', name: 'All Items', slug: 'all', emoji: '' },
  { id: 'women', name: 'Women', slug: 'women', emoji: '' },
  { id: 'men', name: 'Men', slug: 'men', emoji: '' },
  { id: 'bags', name: 'Bags', slug: 'bags', emoji: '' },
  { id: 'jackets', name: 'Jackets', slug: 'jackets', emoji: '' },
  { id: 'fragrance', name: 'Fragrance', slug: 'fragrance', emoji: '' },
  { id: 'beauty', name: 'Beauty', slug: 'beauty', emoji: '' },
];

const SPECIAL_OFFER_POINTS = [
  { id: '01', label: 'Savings combos' },
  { id: '02', label: 'Freeship' },
  { id: '03', label: 'Premium magazines' },
];

function ProductImage({
  imageUrl,
  slug,
  style,
}: {
  imageUrl?: string;
  slug?: string;
  style?: any;
}) {
  const [loadError, setLoadError] = useState(false);
  const fallback =
    (slug && LOCAL_ASSETS_MAP[slug]) ||
    LOCAL_ASSETS_MAP['leather-tote-bag'] ||
    LOCAL_ASSETS_MAP['1'];

  if (!imageUrl || loadError) {
    return <Image source={fallback} style={style} resizeMode="cover" />;
  }

  return (
    <FadeImage
      source={{ uri: imageUrl }}
      style={style}
      resizeMode="cover"
      onError={() => setLoadError(true)}
    />
  );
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

/** "NEW" / "HOT 🔥" tag on product imagery. */
function ProductTag({ tag }: { tag: string }) {
  const { colors } = useAppTheme();
  const hot = tag.includes('🔥') || tag.toLowerCase().includes('hot');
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
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const contentWidth = Math.min(windowWidth, 720);
  const arrivalCardWidth = Math.min(194, (contentWidth - 52) / 2);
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

  const safeTop = insets.top > 0 ? insets.top : (Platform.OS === 'ios' ? 54 : 24);

  const [activeCategory, setActiveCategory] = useState('All Items');
  const [email, setEmail] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [likedItems, setLikedItems] = useState<Record<string, boolean>>({ '1': true });
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const [newArrivals, setNewArrivals] = useState<CardProduct[]>(INITIAL_NEW_ARRIVALS);
  const [favorites, setFavorites] = useState<CardProduct[]>(INITIAL_FAVORITES);
  const [categories, setCategories] = useState<CategoryItem[]>(INITIAL_CATEGORIES);
  // Product rows show skeletons from the first frame until the catalogue answers.
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      setIsLoading(true);
      try {
        const [newestRes, catRes, categoriesRes] = await Promise.allSettled([
          productsApi.listNewest(10),
          productsApi.list({ limit: 12 }),
          productsApi.listCategories(),
        ]);

        if (!mounted) return;

        if (newestRes.status === 'fulfilled' && newestRes.value.length > 0) {
          setNewArrivals(newestRes.value);
        }
        if (catRes.status === 'fulfilled' && catRes.value.items.length > 0) {
          setFavorites(catRes.value.items);
        }
        if (categoriesRes.status === 'fulfilled' && categoriesRes.value.length > 0) {
          setCategories(categoriesRes.value);
        }
      } catch (err) {
        console.warn('Failed to load products from API:', err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    loadData();
    return () => {
      mounted = false;
    };
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const [newestRes, catRes, categoriesRes] = await Promise.allSettled([
        productsApi.listNewest(10),
        productsApi.list({ limit: 12 }),
        productsApi.listCategories(),
      ]);

      if (newestRes.status === 'fulfilled' && newestRes.value.length > 0) {
        setNewArrivals(newestRes.value);
      }
      if (catRes.status === 'fulfilled' && catRes.value.items.length > 0) {
        setFavorites(catRes.value.items);
      }
      if (categoriesRes.status === 'fulfilled' && categoriesRes.value.length > 0) {
        setCategories(categoriesRes.value);
      }
    } catch (err) {
      console.warn('Refresh error:', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  const displayedFavorites = useMemo(() => {
    if (!activeCategory || activeCategory === 'All Items' || activeCategory === 'all' || activeCategory === 'All') {
      return favorites;
    }
    const target = activeCategory.toLowerCase();
    const filtered = favorites.filter(item => {
      const slug = item.categorySlug?.toLowerCase() || '';
      const name = item.category?.toLowerCase() || '';
      return slug === target || name === target || slug.includes(target) || name.includes(target);
    });
    return filtered.length > 0 ? filtered : favorites;
  }, [favorites, activeCategory]);

  const toggleLike = (id: string) => {
    setLikedItems(prev => {
      const isNowLiked = !prev[id];
      Toast.info(isNowLiked ? 'Saved to wishlist' : 'Removed from wishlist', 1.2);
      return { ...prev, [id]: isNowLiked };
    });
  };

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
        style={{ flex: 1, backgroundColor: colors.background.default }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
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

        {/* ─── Hero Banner ─────────────────────────────────── */}
        <FadeInSection delay={0}>
          <PressableCard style={styles.heroBanner}>
            <View style={[styles.heroGradient, { backgroundColor: colors.surface.sand }]}>
              <View style={styles.heroTextContainer}>
                <Text style={[styles.heroEyebrow, { color: colors.text.secondary }]}>Gear up for the season</Text>
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[styles.heroTitle, { color: colors.text.primary, width: Math.min(190, contentWidth * 0.46) }]}>Sports equipment collection.</Text>
                <Button
                  title="Shop collection"
                  accessibilityLabel="Shop the sports equipment collection"
                  size="md"
                  icon="arrow-forward"
                  iconPosition="trailing"
                  onPress={() => router.push('/shop')}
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
        <FadeInSection delay={200} style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text.primary }]}>New arrivals</Text>
            </View>
            <SeeAllLink onPress={() => router.push('/shop')} />
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalScroll} scrollEnabled={!isLoading}>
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
                      <ProductImage imageUrl={item.image} slug={item.slug} style={styles.miniCardImg} />
                      {item.tag && <ProductTag tag={item.tag} />}
                    </View>
                    <View style={styles.miniCardBody}>
                      {/* Color swatches */}
                      <View style={styles.colorSwatches}>
                        {item.colors.map((c, i) => (
                          <View key={i} style={[styles.colorDot, { backgroundColor: c, borderColor: colors.border.strong }]} />
                        ))}
                      </View>
                      <Text style={[styles.miniCardName, { color: colors.text.primary }]} numberOfLines={1}>{item.name}</Text>
                    </View>
                  </PressableScale>
                  <View style={styles.miniCardFooter}>
                    <View style={styles.miniCardPrices}>
                      <Text style={[styles.miniCardPrice, { color: colors.text.primary }]}>{item.price}</Text>
                      {item.oldPrice && <Text style={[styles.miniCardOldPrice, { color: colors.text.tertiary }]}>{item.oldPrice}</Text>}
                    </View>
                    <QuickAddButton product={item} />
                  </View>
                </AntCardBody>
              </AntCard>
            ))}
          </ScrollView>
        </FadeInSection>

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

              <View style={styles.specialInputRow}>
                <View style={[styles.specialInput, { backgroundColor: colors.surface.default, borderColor: emailFocused ? colors.border.focus : colors.border.default }]}>
                  <AntInputItem
                    last
                    clear
                    accessibilityLabel="Your email address"
                    styles={{ container: styles.specialInputContainer, input: { ...typography.body, color: colors.text.primary } }}
                    placeholder="Your email address"
                    placeholderTextColor={colors.text.tertiary}
                    value={email}
                    onChange={setEmail}
                    onFocus={() => setEmailFocused(true)}
                    onBlur={() => setEmailFocused(false)}
                    type="email-address"
                    autoCapitalize="none"
                  />
                </View>
                <IconButton
                  icon="arrow-forward"
                  accessibilityLabel="Subscribe to special offers"
                  variant="primary"
                  size="lg"
                  onPress={() => {
                    if (!email.trim()) {
                      haptics.warning();
                      Toast.info('Please enter your email', 1.5);
                      return;
                    }
                    setEmail('');
                    haptics.success();
                    Toast.success('Subscribed to special offers!', 2);
                  }}
                />
              </View>
            </View>
          </View>
        </FadeInSection>

        {/* ─── Find Your Favourite ─────────────────────────── */}
        <FadeInSection delay={400} style={[styles.section, styles.favouritesSection]}>
          <View style={[styles.sectionHeaderRow, styles.favouritesHeader]}>
            <View style={styles.favouritesHeadingCopy}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text.primary }]}>Find your favourites</Text>
              <Text style={[styles.sectionSub, styles.favouritesSubtitle, { color: colors.text.secondary }]}>Recommended for you</Text>
            </View>
            <SeeAllLink onPress={() => router.push('/shop')} />
          </View>

          {/* Category Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
            style={styles.favouritesFilters}
          >
            {categories.map((cat) => {
              const isSelected = activeCategory.toLowerCase() === cat.name.toLowerCase() || activeCategory.toLowerCase() === cat.slug.toLowerCase();
              return (
                <Chip
                  key={cat.id || cat.slug || cat.name}
                  label={cat.name}
                  selected={isSelected}
                  onPress={() => setActiveCategory(cat.name)}
                  style={styles.catChip}
                />
              );
            })}
          </ScrollView>

          {isLoading ? (
            <Skeleton label="Loading recommendations">
              <TwoColumnGrid columnGap={16} rowGap={24}>
                {[0, 1, 2, 3].map((key) => (
                  <ProductCardSkeleton key={key} width="auto" cardRadius={ui.radius_md} style={styles.gridCell} />
                ))}
              </TwoColumnGrid>
            </Skeleton>
          ) : (
          <TwoColumnGrid columnGap={16} rowGap={24}>
            {displayedFavorites.map((item) => (
              <AntCard key={item.id} style={[styles.gridCell, styles.favCard, { borderRadius: ui.radius_md, borderColor: colors.border.default, backgroundColor: colors.surface.default }]}>
                <AntCardBody style={styles.productCardBody}>
                  <PressableScale
                    scaleTo={pressScale.card}
                    accessibilityLabel={`View ${item.name}`}
                    onPress={() => router.push(`/product/${item.slug || item.id}` as any)}
                  >
                    <View style={[styles.favCardImgWrap, { backgroundColor: colors.surface.muted }]}>
                      <ProductImage imageUrl={item.image} slug={item.slug} style={styles.favCardImg} />
                      {item.tag && <ProductTag tag={item.tag} />}
                      <HeartButton
                        active={!!likedItems[item.id]}
                        onToggle={() => toggleLike(item.id)}
                        accessibilityLabel={`${likedItems[item.id] ? 'Remove' : 'Save'} ${item.name} ${likedItems[item.id] ? 'from' : 'to'} wishlist`}
                        style={styles.heartBtn}
                      />
                    </View>
                    <View style={styles.favCardBody}>
                      {/* Color swatches */}
                      <View style={styles.colorSwatches}>
                        {item.colors.map((c, i) => (
                          <View key={i} style={[styles.colorDot, { backgroundColor: c, borderColor: colors.border.strong }]} />
                        ))}
                      </View>
                      <Text style={[styles.favCardName, { color: colors.text.primary }]} numberOfLines={1}>{item.name}</Text>
                      <View style={styles.favCardSubRow}>
                        <Text style={[styles.favCardSub, { color: colors.text.secondary }]} numberOfLines={1}>{item.subtitle}</Text>
                        <View style={styles.favRating} accessible accessibilityLabel={`Rated ${item.rating} out of 5`}>
                          <Ionicons name="star" size={12} color={colors.commerce.rating} />
                          <Text style={[styles.ratingText, { color: colors.text.secondary }]}>{item.rating}</Text>
                        </View>
                      </View>
                    </View>
                  </PressableScale>
                  <View style={styles.favCardFooter}>
                    <View style={styles.favCardPrices}>
                      <Text style={[styles.favPriceText, { color: colors.text.primary }]}>{item.price}</Text>
                      {item.oldPrice && (
                        <Text style={[styles.favOldPriceText, { color: colors.text.tertiary }]}>
                          {item.oldPrice}
                        </Text>
                      )}
                    </View>
                    <QuickAddButton product={item} />
                  </View>
                </AntCardBody>
              </AntCard>
            ))}
          </TwoColumnGrid>
          )}
        </FadeInSection>

      </ScrollView>

      <NavMenu
        visible={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        categories={categories}
        products={[...newArrivals, ...favorites]}
        isAuthenticated={isAuthenticated}
        user={user}
        cartCount={cartCount}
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
  heroBanner: {
    marginHorizontal: 20,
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
  section: {
    marginTop: 30,
    paddingHorizontal: 20,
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
  horizontalScroll: {
    paddingRight: 4,
    paddingBottom: 2,
  },
  miniCard: {
    marginRight: 12,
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
    paddingHorizontal: 12,
    paddingTop: 14,
  },
  colorSwatches: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 8,
  },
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
    paddingHorizontal: 12,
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
    marginHorizontal: 20,
    marginTop: 30,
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
    paddingRight: 20,
    paddingVertical: 4,
  },
  catChip: {
    marginRight: 8,
  },

  // ─── Favourites Grid ───────────────────────────────
  favouritesSection: {
    marginTop: 40,
  },
  favouritesHeader: {
    marginBottom: 24,
  },
  favouritesHeadingCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  favouritesSubtitle: {
    marginTop: 6,
  },
  favouritesFilters: {
    marginBottom: 24,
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
    paddingHorizontal: 12,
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
    paddingHorizontal: 12,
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

  // ─── FULL SCREEN NAVIGATION MODAL ──────────────────
});
