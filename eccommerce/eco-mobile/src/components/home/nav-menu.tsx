import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Image, Modal, ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { PressableScale } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { ThemeSwitcher } from '@/components/ui/theme-switcher';
import { pressScale, radius, shape, spacing, stagger, useAppTheme } from '@/theme';
import type { CardProduct, CategoryItem } from '@/services/products-api';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type MenuUser = { fullName?: string | null; email?: string | null } | null | undefined;

export type NavMenuProps = {
  visible: boolean;
  onClose: () => void;
  /** Categories from the catalogue API (with product counts when available). */
  categories: CategoryItem[];
  /** Products already loaded on Home — the source of category thumbnails. */
  products: CardProduct[];
  isAuthenticated: boolean;
  user: MenuUser;
  cartCount: number;
  onLogout: () => void;
};

const FALLBACK_CATEGORIES = ['Women', 'Men', 'Bags', 'Jackets', 'Fragrance', 'Beauty'];

/**
 * Bundled art per category: instant, offline, art-directed. Picked by what each image
 * shows (some asset filenames don't match their contents). Others use a loaded product.
 */
const CATEGORY_ART: Record<string, ImageSourcePropType> = {
  men: require('@/assets/images/Velvet Skirt.webp'), // striped rugby shirt
  bags: require('@/assets/images/Linen Blazer.webp'), // crossbody bag
  jackets: require('@/assets/images/p1.webp'), // denim overshirt
  fragrance: require('@/assets/images/p7.webp'), // eau de parfum
};

/** Rows rise in one after another; capped so the bottom of the menu never waits. */
function enter(index: number) {
  return FadeInDown.duration(320)
    .delay(Math.min(index * stagger.step, stagger.max * 2))
    .withInitialValues({ transform: [{ translateY: 12 }] })
    .reduceMotion(ReduceMotion.System);
}

/**
 * Full-screen home menu: search, account, categories, the seasonal drop, shortcuts
 * and appearance — one calm column, grouped by intent, every target ≥ 44pt.
 */
export function NavMenu({ visible, onClose, categories, products, isAuthenticated, user, cartCount, onLogout }: NavMenuProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  // Divider under the header only once content scrolls beneath it.
  const [scrolled, setScrolled] = useState(false);

  const go = (href: Href) => {
    onClose();
    router.push(href);
  };

  const categoryRows = (() => {
    const fromApi = categories.filter((c) => c.slug !== 'all' && c.name.toLowerCase() !== 'all items');
    const list = fromApi.length > 0
      ? fromApi
      : FALLBACK_CATEGORIES.map((name) => ({ id: name, name, slug: name.toLowerCase(), emoji: '' }) as CategoryItem);
    // When the API reports counts, hide empty categories — they'd be dead ends.
    const hasCounts = list.some((c) => typeof c.productCount === 'number');
    const visible = hasCounts ? list.filter((c) => (c.productCount ?? 0) > 0) : list;
    // Merchandising order (apparel first), unknown categories after, alphabetical.
    const rank = (c: CategoryItem) => {
      const i = FALLBACK_CATEGORIES.findIndex((name) => name.toLowerCase() === c.slug.toLowerCase());
      return i === -1 ? FALLBACK_CATEGORIES.length : i;
    };
    return [...visible].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  })();

  /** Bundled art first, then the first loaded product in that category. */
  const artFor = (slug: string): ImageSourcePropType | undefined => {
    const key = slug.toLowerCase();
    if (CATEGORY_ART[key]) return CATEGORY_ART[key];
    const product = products.find((p) => p.categorySlug?.toLowerCase() === key && p.image);
    return product ? { uri: product.image } : undefined;
  };

  const initial = (user?.fullName?.trim()?.[0] || user?.email?.[0] || 'E').toUpperCase();
  const version = Constants.expoConfig?.version;

  let row = 0;

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { backgroundColor: colors.background.default, paddingTop: insets.top }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        {/* Header */}
        <View style={[styles.header, { borderBottomColor: scrolled ? colors.border.subtle : 'transparent' }]}>
          <View style={styles.wordmark} accessible accessibilityLabel="eco">
            <Text maxFontSizeMultiplier={1} style={[styles.wordmarkText, { color: colors.text.primary }]}>eco</Text>
          </View>
          <IconButton icon="close" accessibilityLabel="Close menu" variant="tonal" haptic="light" onPress={onClose} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing['3xl'] }]}
          scrollEventThrottle={32}
          onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 4)}
          showsVerticalScrollIndicator={false}>
          {/* Search */}
          <Animated.View entering={enter(row++)}>
            <PressableScale
              scaleTo={pressScale.subtle}
              accessibilityLabel="Search products"
              accessibilityHint="Opens the shop"
              onPress={() => go('/shop')}
              style={[styles.search, { backgroundColor: colors.surface.muted }]}>
              <Ionicons name="search" size={18} color={colors.icon.secondary} />
              <Text variant="bodyLarge" tone="tertiary" style={styles.searchText}>
                Search products, brands…
              </Text>
            </PressableScale>
          </Animated.View>

          {/* Account */}
          <Animated.View entering={enter(row++)}>
            {isAuthenticated ? (
              <PressableScale
                scaleTo={pressScale.card}
                haptic="selection"
                accessibilityLabel={`Your account, ${user?.fullName || user?.email || 'eco member'}`}
                onPress={() => go('/profile')}
                style={[styles.member, { backgroundColor: colors.surface.sand }]}>
                <View style={[styles.avatar, { backgroundColor: colors.action.primary }]}>
                  <Text variant="titleSmall" style={{ color: colors.action.onPrimary }}>{initial}</Text>
                </View>
                <View style={styles.flex}>
                  <Text variant="titleSmall" numberOfLines={1}>{user?.fullName || 'eco member'}</Text>
                  <Text variant="bodySmall" tone="secondary" numberOfLines={1}>{user?.email || 'Signed in'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.icon.tertiary} />
              </PressableScale>
            ) : (
              <View style={[styles.guest, { backgroundColor: colors.surface.sand }]}>
                <Text variant="titleLarge">Welcome to eco</Text>
                <Text variant="body" tone="secondary" style={styles.guestCopy}>
                  Sign in to track orders, keep your wishlist and check out faster.
                </Text>
                <View style={styles.guestActions}>
                  <Button title="Sign in" size="md" onPress={() => go('/login')} style={styles.flex} />
                  <Button title="Create account" variant="outline" size="md" onPress={() => go('/signup')} style={styles.flex} />
                </View>
              </View>
            )}
          </Animated.View>

          {/* Categories */}
          <Animated.View entering={enter(row++)} style={styles.sectionHeader}>
            <Text variant="overline" tone="secondary">Shop by category</Text>
            <PressableScale
              scaleTo={pressScale.chip}
              accessibilityLabel="View all products"
              hitSlop={12}
              onPress={() => go('/shop')}
              style={styles.viewAll}>
              <Text variant="label" tone="primary">View all</Text>
              <Ionicons name="arrow-forward" size={14} color={colors.icon.primary} />
            </PressableScale>
          </Animated.View>

          <View>
            <MenuRow
              entering={enter(row++)}
              label="New arrivals"
              meta="Fresh this week"
              fallbackIcon="sparkles"
              featured
              trailing={
                <View style={[styles.newPill, { backgroundColor: colors.commerce.badgeNew }]}>
                  <Text variant="badge" style={{ color: colors.commerce.onBadgeNew }}>New</Text>
                </View>
              }
              onPress={() => go('/shop')}
            />
            {categoryRows.map((category) => (
              <MenuRow
                key={category.id}
                entering={enter(row++)}
                label={category.name}
                meta={
                  category.productCount
                    ? `${category.productCount} ${category.productCount === 1 ? 'product' : 'products'}`
                    : 'Shop now'
                }
                art={artFor(category.slug)}
                fallbackIcon="pricetag-outline"
                last={category === categoryRows[categoryRows.length - 1]}
                onPress={() => go({ pathname: '/shop', params: { category: category.slug } })}
              />
            ))}
          </View>

          {/* Seasonal drop */}
          <Animated.View entering={enter(row++)}>
            <PressableScale
              scaleTo={pressScale.card}
              haptic="selection"
              accessibilityLabel="Sustainable Essentials, SS26 drop 01. Shop the drop"
              onPress={() => go('/shop')}
              style={[styles.drop, { backgroundColor: colors.surface.sage }]}>
              <View style={styles.dropCopy}>
                <Text variant="overline" tone="accent">SS26 · Drop 01</Text>
                <Text variant="titleLarge" style={styles.dropTitle}>Sustainable{'\n'}Essentials</Text>
                <View style={[styles.dropCta, { backgroundColor: colors.action.primary }]}>
                  <Text variant="labelSmall" style={{ color: colors.action.onPrimary }}>Shop the drop</Text>
                  <Ionicons name="arrow-forward" size={13} color={colors.action.onPrimary} />
                </View>
              </View>
              <Image source={require('@/assets/images/p3.webp')} style={styles.dropImage} resizeMode="cover" accessible={false} />
            </PressableScale>
          </Animated.View>

          {/* Shortcuts */}
          <Animated.View entering={enter(row++)}>
            <Text variant="overline" tone="secondary" style={styles.sectionLabel}>Your eco</Text>
            <View style={styles.shortcuts}>
              <Shortcut icon="receipt-outline" label="Orders" onPress={() => go(isAuthenticated ? '/orders' : '/login')} />
              <Shortcut icon="heart-outline" label="Wishlist" onPress={() => go('/wishlist')} />
              <Shortcut icon="bag-handle-outline" label="Bag" badge={cartCount} onPress={() => go('/bag')} />
              <Shortcut icon="person-outline" label="Profile" onPress={() => go(isAuthenticated ? '/profile' : '/login')} />
            </View>
          </Animated.View>

          {/* Appearance */}
          <Animated.View entering={enter(row++)}>
            <Text variant="overline" tone="secondary" style={styles.sectionLabel}>Appearance</Text>
            <ThemeSwitcher />
          </Animated.View>

          {/* Footer */}
          <Animated.View entering={enter(row++)} style={[styles.footer, { borderTopColor: colors.border.subtle }]}>
            {isAuthenticated ? (
              <PressableScale
                scaleTo={pressScale.chip}
                haptic="warning"
                accessibilityLabel="Sign out"
                onPress={() => {
                  onClose();
                  onLogout();
                }}
                style={styles.signOut}>
                <Ionicons name="log-out-outline" size={18} color={colors.status.danger.text} />
                <Text variant="label" tone="danger">Sign out</Text>
              </PressableScale>
            ) : null}
            <Text variant="caption" tone="tertiary">
              eco{version ? ` · v${version}` : ''} · Free returns within 30 days
            </Text>
          </Animated.View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function MenuRow({
  label,
  meta,
  art,
  fallbackIcon,
  trailing,
  featured = false,
  last = false,
  entering,
  onPress,
}: {
  label: string;
  meta?: string;
  art?: ImageSourcePropType;
  fallbackIcon: IoniconName;
  trailing?: ReactNode;
  /** Brand-filled tile instead of a photo (New arrivals). */
  featured?: boolean;
  last?: boolean;
  entering: ReturnType<typeof enter>;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Animated.View entering={entering}>
      <PressableScale
        scaleTo={pressScale.subtle}
        pressedOpacity={0.7}
        haptic="selection"
        accessibilityLabel={meta ? `${label}, ${meta}` : label}
        onPress={onPress}
        style={styles.row}>
        <View style={[styles.thumb, { backgroundColor: featured ? colors.action.primary : colors.surface.muted }]}>
          {art && !featured ? (
            <Image source={art} style={styles.thumbImage} resizeMode="cover" accessible={false} />
          ) : (
            <Ionicons name={fallbackIcon} size={22} color={featured ? colors.action.onPrimary : colors.icon.secondary} />
          )}
        </View>
        {/* Inset separator: starts after the thumbnail, like native grouped lists. */}
        <View style={[styles.rowBody, !last && { borderBottomColor: colors.border.subtle, borderBottomWidth: StyleSheet.hairlineWidth }]}>
          <View style={styles.flex}>
            <Text variant="titleSmall" numberOfLines={1}>{label}</Text>
            {meta ? <Text variant="caption" tone="tertiary" numberOfLines={1}>{meta}</Text> : null}
          </View>
          {trailing}
          <Ionicons name="chevron-forward" size={16} color={colors.icon.tertiary} />
        </View>
      </PressableScale>
    </Animated.View>
  );
}

function Shortcut({ icon, label, badge = 0, onPress }: { icon: IoniconName; label: string; badge?: number; onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <PressableScale
      scaleTo={pressScale.card}
      haptic="selection"
      accessibilityLabel={badge > 0 ? `${label}, ${badge} items` : label}
      onPress={onPress}
      style={[styles.shortcut, { backgroundColor: colors.surface.muted }]}>
      <View>
        <Ionicons name={icon} size={22} color={colors.icon.primary} />
        {badge > 0 ? (
          <View style={[styles.badge, { backgroundColor: colors.commerce.badgeSale, borderColor: colors.surface.muted }]}>
            <Text maxFontSizeMultiplier={1} style={[styles.badgeText, { color: colors.commerce.onBadgeSale }]}>
              {badge > 9 ? '9+' : badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="labelSmall" numberOfLines={1}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: {
    height: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wordmarkText: { fontFamily: 'Poppins_700Bold', fontSize: 24, lineHeight: 30, letterSpacing: -0.8 },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, gap: spacing['2xl'] },

  search: {
    height: 52,
    borderRadius: shape.input,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  searchText: { flex: 1 },

  guest: { borderRadius: shape.card, padding: spacing.xl },
  guestCopy: { marginTop: spacing.xs },
  guestActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  member: {
    borderRadius: shape.card,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: { width: 48, height: 48, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -spacing.sm },
  sectionLabel: { marginBottom: spacing.md },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: shape.thumbnail,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImage: { width: '100%', height: '100%' },
  rowBody: {
    flex: 1,
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  newPill: { borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: 3 },

  drop: {
    borderRadius: shape.card,
    overflow: 'hidden',
    flexDirection: 'row',
    height: 176,
  },
  dropCopy: { flex: 1, padding: spacing.xl, justifyContent: 'space-between', gap: spacing.md },
  dropTitle: { marginTop: spacing.xs },
  dropCta: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  dropImage: { width: '42%', height: '100%' },

  shortcuts: { flexDirection: 'row', gap: spacing.sm },
  shortcut: {
    flex: 1,
    minHeight: 84,
    borderRadius: shape.tile,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: 'Poppins_600SemiBold', fontSize: 11, lineHeight: 14 },

  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.xl,
    gap: spacing.lg,
  },
  signOut: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start', minHeight: 44 },
});
