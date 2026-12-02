import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { PressableScale } from '@/components/ui/pressable';
import { Text, type TextTone } from '@/components/ui/text';
import { ThemeSwitcher } from '@/components/ui/theme-switcher';
import { duration, easing, haptic, pressScale, radius, spacing, spring, useAppTheme, type HapticKind } from '@/theme';
import type { CategoryItem } from '@/services/products-api';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type MenuUser = { fullName?: string | null; email?: string | null } | null | undefined;

export type NavMenuProps = {
  visible: boolean;
  onClose: () => void;
  /** Categories from the catalogue API (with product counts when available). */
  categories: CategoryItem[];
  isAuthenticated: boolean;
  user: MenuUser;
  onLogout: () => void;
};

const FALLBACK_CATEGORIES = ['Women', 'Men', 'Bags', 'Jackets', 'Fragrance', 'Beauty'];

/** The drawer covers most of the screen, so the page behind it stays in view. */
const PANEL_FRACTION = 0.86;
const PANEL_MAX_WIDTH = 400;

const OPEN = { duration: duration.slow, easing: easing.enter, reduceMotion: ReduceMotion.System };
const CLOSE = { duration: duration.normal, easing: easing.exit, reduceMotion: ReduceMotion.System };
/** Back to rest after a swipe that didn't go far enough, never past the screen edge. */
const SETTLE = { ...spring.snappy, overshootClamping: true };

/** Product photos are shot on this grey; the feature frame matches it so the photo's edges disappear. */
const PHOTO_BACKDROP = '#F2F2F2';
const FEATURE_IMAGE = require('@/assets/images/p3.webp');

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Stocked categories in merchandising order (apparel first), unknown ones after, alphabetical. */
function menuCategories(categories: CategoryItem[]): CategoryItem[] {
  const fromApi = categories.filter((c) => c.slug !== 'all' && c.name.toLowerCase() !== 'all items');
  const list =
    fromApi.length > 0
      ? fromApi
      : FALLBACK_CATEGORIES.map((name) => ({ id: name, name, slug: name.toLowerCase(), emoji: '' }) as CategoryItem);
  // When the API reports counts, hide empty categories — they'd be dead ends.
  const hasCounts = list.some((c) => typeof c.productCount === 'number');
  const stocked = hasCounts ? list.filter((c) => (c.productCount ?? 0) > 0) : list;
  const rank = (c: CategoryItem) => {
    const i = FALLBACK_CATEGORIES.findIndex((name) => name.toLowerCase() === c.slug.toLowerCase());
    return i === -1 ? FALLBACK_CATEGORIES.length : i;
  };
  return [...stocked].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/**
 * Home menu: a drawer from the left edge. Categories lead in large type; account,
 * orders and appearance sit quietly below. Close it with the ✕, a tap on the page
 * behind, a swipe back towards the edge, or the system back gesture.
 */
export function NavMenu({ visible, onClose, categories, isAuthenticated, user, onLogout }: NavMenuProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { colors, isDark } = useAppTheme();

  const panelWidth = Math.min(Math.round(screenWidth * PANEL_FRACTION), PANEL_MAX_WIDTH);

  // `visible` is the parent's intent; the modal stays mounted until the panel has slid out.
  const [mounted, setMounted] = useState(visible);
  // Hairline under the header only once content scrolls beneath it.
  const [scrolled, setScrolled] = useState(false);
  // Panel position, -panelWidth (hidden) … 0 (open). The scrim and the list reveal follow it.
  const offset = useSharedValue(-panelWidth);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) {
      setScrolled(false);
      return;
    }
    if (visible) {
      offset.value = withTiming(0, OPEN);
    } else {
      offset.value = withTiming(-panelWidth, CLOSE, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(setMounted, false);
      });
    }
  }, [visible, mounted, panelWidth, offset]);

  // The swipe handler is created once; it reads the latest width and close callback from here.
  const latest = useRef({ onClose, panelWidth });
  // When the last swipe ended, so a drag that ends over a row never counts as a tap on it.
  const swipeEndedAt = useRef(0);
  useEffect(() => {
    latest.current = { onClose, panelWidth };
  });

  // Drag the panel back towards the edge to close it. It follows the finger; a short or
  // slow drag springs back open. Vertical scrolling and taps are left alone.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => g.dx < -10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          offset.value = Math.min(0, Math.max(-latest.current.panelWidth, g.dx));
        },
        onPanResponderRelease: (_, g) => {
          swipeEndedAt.current = Date.now();
          if (g.dx < -latest.current.panelWidth * 0.3 || g.vx < -0.5) latest.current.onClose();
          else offset.value = withSpring(0, SETTLE);
        },
        onPanResponderTerminate: () => {
          swipeEndedAt.current = Date.now();
          offset.value = withSpring(0, SETTLE);
        },
      }),
    [offset],
  );

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(offset.value, [-panelWidth, 0], [0, 1], Extrapolation.CLAMP),
  }));
  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  if (!mounted) return null;

  const justSwiped = () => Date.now() - swipeEndedAt.current < 300;

  // Close and go at once: the destination appears behind the panel as it slides away.
  const go = (href: Href) => {
    if (justSwiped()) return;
    onClose();
    router.push(href);
  };

  const links: { key: string; label: string; href: Href }[] = [
    { key: 'new', label: 'New arrivals', href: '/shop' },
    ...menuCategories(categories).map((category) => ({
      key: category.id,
      label: category.name,
      href: { pathname: '/shop', params: { category: category.slug } } as Href,
    })),
  ];

  const name = user?.fullName?.trim() || 'eco member';
  const initial = (user?.fullName?.trim()?.[0] || user?.email?.[0] || 'E').toUpperCase();
  const version = Constants.expoConfig?.version;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel="Close menu"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay.scrim }, scrimStyle]}
      />

      <Animated.View
        {...swipe.panHandlers}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
        style={[
          styles.panel,
          { width: panelWidth, paddingTop: insets.top, backgroundColor: colors.background.default },
          panelStyle,
        ]}>
        <View style={[styles.header, { borderBottomColor: scrolled ? colors.border.subtle : 'transparent' }]}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1}
            style={[styles.wordmark, { color: colors.text.primary }]}>
            eco
          </Text>
          <IconButton icon="close" accessibilityLabel="Close menu" variant="tonal" haptic="light" onPress={onClose} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing['3xl'] }]}
          scrollEventThrottle={32}
          onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 4)}
          showsVerticalScrollIndicator={false}>
          {/* Account */}
          {isAuthenticated ? (
            <PressRow accessibilityLabel={`Your account, ${name}`} onPress={() => go('/profile')} style={styles.account}>
              {() => (
                <>
                  <View style={[styles.avatar, { backgroundColor: colors.surface.muted }]}>
                    <Text variant="titleSmall">{initial}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text variant="titleSmall" numberOfLines={1}>
                      {name}
                    </Text>
                    {user?.email ? (
                      <Text variant="bodySmall" tone="secondary" numberOfLines={1}>
                        {user.email}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.icon.tertiary} />
                </>
              )}
            </PressRow>
          ) : (
            <View style={styles.guest}>
              <Text variant="title">Welcome to eco</Text>
              <Text variant="body" tone="secondary">
                Sign in to track orders and check out faster.
              </Text>
              <View style={styles.guestActions}>
                <Button title="Sign in" size="md" onPress={() => go('/login')} style={styles.flex} />
                <Button title="Create account" variant="outline" size="md" onPress={() => go('/signup')} style={styles.flex} />
              </View>
            </View>
          )}

          <View style={[styles.rule, { backgroundColor: colors.border.subtle }]} />

          {/* Categories lead the menu */}
          <View>
            {links.map((link, index) => (
              <CategoryRow
                key={link.key}
                label={link.label}
                index={index}
                offset={offset}
                panelWidth={panelWidth}
                onPress={() => go(link.href)}
              />
            ))}
          </View>

          {/* Seasonal feature */}
          <PressableScale
            scaleTo={pressScale.card}
            haptic="selection"
            accessibilityLabel="Sustainable Essentials, spring–summer 2026 collection"
            accessibilityHint="Opens the shop"
            onPress={() => go('/shop')}
            style={styles.feature}>
            <View style={styles.featureMedia}>
              <Image source={FEATURE_IMAGE} resizeMode="contain" style={styles.featureImage} accessible={false} />
            </View>
            <View style={styles.featureCopy}>
              <Text variant="titleSmall">Sustainable Essentials</Text>
              <Text variant="bodySmall" tone="secondary">
                Spring–summer 2026 collection
              </Text>
            </View>
          </PressableScale>

          <View style={[styles.rule, { backgroundColor: colors.border.subtle }]} />

          <LinkRow icon="receipt-outline" label="Orders" chevron onPress={() => go(isAuthenticated ? '/orders' : '/login')} />

          <View style={styles.appearance}>
            <Text variant="label" tone="secondary">
              Appearance
            </Text>
            <ThemeSwitcher />
          </View>

          {isAuthenticated ? (
            <LinkRow
              icon="log-out-outline"
              label="Sign out"
              tone="danger"
              hapticKind="warning"
              style={styles.signOut}
              onPress={() => {
                if (justSwiped()) return;
                onClose();
                onLogout();
              }}
            />
          ) : null}

          <View style={styles.footer}>
            <Text variant="caption" tone="tertiary">
              Free returns within 30 days
            </Text>
            {version ? (
              <Text variant="caption" tone="tertiary">
                Version {version}
              </Text>
            ) : null}
          </View>
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

/**
 * A list row with native-style touch feedback: a soft highlight that appears on touch and
 * fades on release (no shrinking rows). A short press delay keeps scrolling from flashing
 * rows. `children` receives the press progress (0…1) for extra feedback.
 */
function PressRow({
  accessibilityLabel,
  onPress,
  hapticKind = 'selection',
  style,
  children,
}: {
  accessibilityLabel: string;
  onPress: () => void;
  hapticKind?: HapticKind;
  style?: StyleProp<ViewStyle>;
  children: (progress: SharedValue<number>) => ReactNode;
}) {
  const { colors } = useAppTheme();
  const progress = useSharedValue(0);
  const highlightStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      unstable_pressDelay={70}
      onPressIn={() => {
        progress.value = withTiming(1, { duration: duration.instant });
      }}
      onPressOut={() => {
        progress.value = withTiming(0, { duration: duration.normal, easing: easing.standard });
      }}
      onPress={() => {
        // Even a quick tap shows the highlight before it fades.
        progress.value = withSequence(
          withTiming(1, { duration: duration.instant }),
          withTiming(0, { duration: duration.slow, easing: easing.standard }),
        );
        haptic(hapticKind);
        onPress();
      }}
      style={[styles.pressRow, style]}>
      <Animated.View style={[styles.highlight, { backgroundColor: colors.surface.muted }, highlightStyle]} />
      {children(progress)}
    </Pressable>
  );
}

/** A category in large type. As the drawer opens, each name trails it slightly more than the one above, then settles. */
function CategoryRow({
  label,
  index,
  offset,
  panelWidth,
  onPress,
}: {
  label: string;
  index: number;
  offset: SharedValue<number>;
  panelWidth: number;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const step = Math.min(index, 8);
  const revealStyle = useAnimatedStyle(() => {
    const open = 1 + offset.value / panelWidth;
    return {
      opacity: interpolate(open, [0.3 + step * 0.06, 1], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateX: interpolate(open, [0, 1], [-(12 + step * 8), 0], Extrapolation.CLAMP) }],
    };
  });

  return (
    <Animated.View style={revealStyle}>
      <PressRow accessibilityLabel={label} onPress={onPress} style={styles.categoryRow}>
        {(progress) => (
          <>
            <Text variant="headline" weight="medium" numberOfLines={1} style={styles.flex}>
              {label}
            </Text>
            <PressArrow progress={progress} color={colors.icon.secondary} />
          </>
        )}
      </PressRow>
    </Animated.View>
  );
}

/** Slides in from the left while its row is pressed. */
function PressArrow({ progress, color }: { progress: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: (progress.value - 1) * 10 }],
  }));
  return (
    <Animated.View style={style}>
      <Ionicons name="arrow-forward" size={20} color={color} />
    </Animated.View>
  );
}

function LinkRow({
  icon,
  label,
  tone = 'primary',
  chevron = false,
  hapticKind,
  style,
  onPress,
}: {
  icon: IoniconName;
  label: string;
  tone?: Extract<TextTone, 'primary' | 'danger'>;
  chevron?: boolean;
  hapticKind?: HapticKind;
  style?: StyleProp<ViewStyle>;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const tint = tone === 'danger' ? colors.status.danger.text : colors.icon.secondary;
  return (
    <PressRow accessibilityLabel={label} onPress={onPress} hapticKind={hapticKind} style={[styles.linkRow, style]}>
      {() => (
        <>
          <Ionicons name={icon} size={20} color={tint} />
          <Text variant="bodyLarge" weight="medium" tone={tone} style={styles.flex}>
            {label}
          </Text>
          {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.icon.tertiary} /> : null}
        </>
      )}
    </PressRow>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },

  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    borderTopRightRadius: radius['2xl'],
    borderBottomRightRadius: radius['2xl'],
  },
  header: {
    height: 60,
    paddingLeft: spacing['2xl'],
    paddingRight: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  wordmark: { fontFamily: 'Poppins_700Bold', fontSize: 24, lineHeight: 30, letterSpacing: -0.8 },
  content: { paddingHorizontal: spacing['2xl'], paddingTop: spacing.md },

  pressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    // The highlight reaches a little past the text edge; the text stays aligned with the page.
    marginHorizontal: -spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  highlight: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.md, pointerEvents: 'none' },

  account: { paddingVertical: spacing.md },
  avatar: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  guest: { gap: spacing.xs, paddingVertical: spacing.sm },
  guestActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },

  rule: { height: StyleSheet.hairlineWidth, marginVertical: spacing.xl },

  categoryRow: { minHeight: 52, paddingVertical: spacing.sm },

  feature: { marginTop: spacing['3xl'] },
  featureMedia: { aspectRatio: 4 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: PHOTO_BACKDROP },
  // Taller than its frame, so the garment sits centred with room around it.
  featureImage: { position: 'absolute', left: 0, top: '-17.5%', width: '100%', height: '135%' },
  featureCopy: { marginTop: spacing.md, gap: spacing['2xs'] },

  linkRow: { minHeight: 52 },
  appearance: { gap: spacing.md, marginTop: spacing.lg },
  signOut: { marginTop: spacing.xl },
  footer: { gap: spacing['2xs'], marginTop: spacing['3xl'] },
});
