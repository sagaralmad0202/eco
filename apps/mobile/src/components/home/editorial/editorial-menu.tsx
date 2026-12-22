import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ComponentProps } from 'react';
import { BackHandler, Linking, Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui/text';
import { ThemeSwitcher } from '@/components/ui/theme-switcher';
import { Touchable } from '@/components/ui/touchable';
import { duration, easing, haptics, useAppTheme } from '@/theme';
import { SUPPORT_IS_PLACEHOLDER, SUPPORT_PHONE } from '@/constants/brand';
import type { CategoryNode } from '@/services/products-api';

import { SocialIcons } from './editorial-footer';
import { KitIcon } from './kit-icon';
import { Diamond, DiamondRule, headingFace, useEditorialLayout } from './primitives';

type IoniconName = ComponentProps<typeof Ionicons>['name'];
type MenuUser = { fullName?: string | null; email?: string | null } | null | undefined;

export type EditorialMenuProps = {
  visible: boolean;
  onClose: () => void;
  /** Departments → categories → sub-categories from the catalogue API. */
  departments: CategoryNode[];
  isAuthenticated: boolean;
  user: MenuUser;
  onLogout: () => void;
};

/** Shown until the catalogue answers, so the tabs are never empty. */
const FALLBACK_DEPARTMENTS: CategoryNode[] = [
  { id: 'women', name: 'Women', slug: 'women', productCount: 0, children: [] },
  { id: 'men', name: 'Men', slug: 'men', productCount: 0, children: [] },
];

const OPEN = { duration: duration.slow, easing: easing.enter, reduceMotion: ReduceMotion.System };
const CLOSE = { duration: duration.normal, easing: easing.exit, reduceMotion: ReduceMotion.System };

/**
 * Kit menu (Figma 969:9278, 375 × 640): full-screen white sheet from the left with a ✕,
 * tracked department tabs (the active one dark with an accent diamond under it, over a thin
 * rule), accordion rows in Tenor Sans with a chevron, icon rows, the diamond rule and the
 * social icons; 969:9309 shows a category open (chevron up, indented sub-items). eco's departments fill the tabs and its categories the rows; a category opens
 * to its sub-categories. Account, orders, the store page, appearance and sign out sit with the
 * icon rows. Close with the ✕ or the system back gesture.
 */
export function EditorialMenu({ visible, onClose, departments, isAuthenticated, user, onLogout }: EditorialMenuProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { colors, isDark } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();

  const tree = departments.length ? departments : FALLBACK_DEPARTMENTS;
  const [activeSlug, setActiveSlug] = useState(tree[0]?.slug);
  const [expanded, setExpanded] = useState<string | null>(null);
  const active = tree.find((d) => d.slug === activeSlug) ?? tree[0];

  // Stays mounted until the sheet has slid out.
  const [mounted, setMounted] = useState(visible);
  const offset = useSharedValue(-screenWidth);
  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);
  useEffect(() => {
    if (!mounted) return;
    if (visible) offset.value = withTiming(0, OPEN);
    else
      offset.value = withTiming(-screenWidth, CLOSE, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(setMounted, false);
      });
  }, [visible, mounted, screenWidth, offset]);
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  // The side line's thumb: as much of the track as the menu shows, moving with the scroll.
  const scrolled = useSharedValue(0);
  const [viewHeight, setViewHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const track = Math.max(0, viewHeight - s(82));
  const thumb = contentHeight > 0 ? track * Math.min(1, viewHeight / contentHeight) : 0;
  const thumbStyle = useAnimatedStyle(() => {
    const range = Math.max(1, contentHeight - viewHeight);
    return { height: thumb, transform: [{ translateY: (track - thumb) * Math.min(1, Math.max(0, scrolled.value / range)) }] };
  });

  if (!mounted) return null;

  const go = (href: Href) => {
    onClose();
    router.push(href);
  };
  const shop = (params: Record<string, string>) => ({ pathname: '/shop', params }) as Href;

  const ink = colors.editorial.ink;
  const grey = colors.editorial.muted;
  const rowFont = fs(16);
  const tabFont = fs(14);
  const name = user?.fullName?.trim() || user?.email || 'Your account';
  const version = Constants.expoConfig?.version;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Animated.View
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
        style={[styles.sheet, { backgroundColor: colors.editorial.sheet, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }, sheetStyle]}
      >
        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          activeOpacity={0.6}
          onPress={onClose}
          style={[styles.close, { marginLeft: s(28) - 24, marginTop: s(22) - 24 }]}
        >
          <KitIcon name="close" size={s(24)} color={colors.editorial.body} />
        </Touchable>

        <View style={styles.flex}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + s(32) }}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onLayout={(event) => setViewHeight(event.nativeEvent.layout.height)}
          onContentSizeChange={(_, height) => setContentHeight(height)}
          onScroll={(event) => { scrolled.value = event.nativeEvent.contentOffset.y; }}
        >
          {/* Department tabs over a thin rule; the active one is dark with an accent line and diamond under it. */}
          <View style={{ paddingTop: s(8) }}>
            <View style={[styles.tabRule, { left: s(19), right: s(46), bottom: s(5), backgroundColor: grey }]} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ gap: s(46), paddingLeft: s(19), paddingRight: s(8) }}>
              {tree.map((dept) => {
                const selected = dept.slug === active?.slug;
                return (
                  <Touchable
                    key={dept.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    accessibilityLabel={dept.name}
                    activeOpacity={0.7}
                    hitSlop={{ top: 4, bottom: 4, left: 16, right: 16 }}
                    onPress={() => {
                      haptics.selection();
                      setActiveSlug(dept.slug);
                      setExpanded(null);
                    }}
                    style={{ paddingBottom: s(10) }}
                  >
                    <Text
                      maxFontSizeMultiplier={1.4}
                      style={[headingFace, { color: colors.editorial.body, opacity: selected ? 1 : 0.5, fontSize: tabFont, lineHeight: tabFont * (34 / 14), letterSpacing: 3 }]}
                    >
                      {dept.name.toUpperCase()}
                    </Text>
                    {selected ? (
                      <View style={[styles.tabLine, { bottom: s(5) - 4 }]}>
                        <View style={[styles.tabAccent, { backgroundColor: colors.editorial.accent }]} />
                        <Diamond size={6} color={colors.editorial.accent} />
                      </View>
                    ) : null}
                  </Touchable>
                );
              })}
            </ScrollView>
          </View>

          {/* Rows: new in this department, then each category; a category opens to its sub-categories. */}
          <View style={{ marginTop: s(14.7), paddingLeft: s(17.6), paddingRight: s(41.4) }}>
            <MenuRow label="New" font={rowFont} chevron={expanded === 'new' ? 'up' : 'down'} expanded={expanded === 'new'} onPress={() => setExpanded(expanded === 'new' ? null : 'new')} />
            {expanded === 'new' ? (
              <View style={{ paddingLeft: s(18.4) }}>
                <MenuRow label="All new" font={rowFont} sub onPress={() => go(shop({ collection: 'new-arrivals', category: active?.slug ?? 'all' }))} />
                {active?.children.map((cat) => (
                  <MenuRow key={cat.id} label={cat.name} font={rowFont} sub onPress={() => go(shop({ collection: 'new-arrivals', category: cat.slug }))} />
                ))}
              </View>
            ) : null}
            {active?.children.map((cat) => {
              const open = expanded === cat.id;
              const hasChildren = cat.children.length > 0;
              return (
                <View key={cat.id}>
                  <MenuRow
                    label={cat.name}
                    font={rowFont}
                    chevron={hasChildren ? (open ? 'up' : 'down') : 'forward'}
                    expanded={hasChildren ? open : undefined}
                    onPress={() => (hasChildren ? setExpanded(open ? null : cat.id) : go(shop({ category: cat.slug })))}
                  />
                  {open ? (
                    <View style={{ paddingLeft: s(18.4) }}>
                      <MenuRow label={`All ${cat.name}`} font={rowFont} sub onPress={() => go(shop({ category: cat.slug }))} />
                      {cat.children.map((sub) => (
                        <MenuRow key={sub.id} label={sub.name} font={rowFont} sub onPress={() => go(shop({ category: sub.slug }))} />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
            {!active?.children.length ? (
              <MenuRow label={`All ${active?.name ?? 'products'}`} font={rowFont} chevron="forward" onPress={() => go(shop({ category: active?.slug ?? 'all' }))} />
            ) : null}
          </View>

          {/* The kit's phone and store rows, its rule and social icons; eco's own rows follow. */}
          <View style={{ marginTop: s(18.8), paddingHorizontal: s(18.3) }}>
            {SUPPORT_PHONE ? (
              <IconRow
                icon="call-outline"
                label={SUPPORT_PHONE}
                font={rowFont}
                spaced
                onPress={SUPPORT_IS_PLACEHOLDER.phone ? undefined : () => void Linking.openURL(`tel:${SUPPORT_PHONE.replace(/[^+\d]/g, '')}`)}
              />
            ) : null}
            <IconRow icon="location-outline" label="Eco store" font={rowFont} onPress={() => go('/products')} />
          </View>
          <View style={{ alignItems: 'center', marginTop: s(19.7) }}>
            <DiamondRule color={colors.editorial.label} />
            <View style={{ marginTop: s(12) }}>
              <SocialIcons pitch={59} color={colors.editorial.label} />
            </View>
          </View>

          <View style={{ marginTop: s(20), paddingHorizontal: s(18.3) }}>
            <IconRow icon="receipt-outline" label="My orders" font={rowFont} onPress={() => go(isAuthenticated ? '/orders' : '/login')} />
            {isAuthenticated ? (
              <IconRow icon="person-outline" label={name} font={rowFont} onPress={() => go('/profile')} />
            ) : (
              <>
                <IconRow icon="log-in-outline" label="Sign in" font={rowFont} onPress={() => go('/login')} />
                <IconRow icon="person-add-outline" label="Create account" font={rowFont} onPress={() => go('/signup')} />
              </>
            )}
            {isAuthenticated ? (
              <IconRow
                icon="log-out-outline"
                label="Sign out"
                font={rowFont}
                onPress={() => {
                  onClose();
                  onLogout();
                }}
              />
            ) : null}
          </View>

          <View style={{ marginTop: s(16), paddingHorizontal: gutter, gap: s(10) }}>
            <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: grey, fontSize: fs(12), letterSpacing: fs(12) * 0.2 }]}>
              APPEARANCE
            </Text>
            <ThemeSwitcher />
          </View>

          {version ? (
            <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: grey, fontSize: fs(11), textAlign: 'center', marginTop: s(24) }]}>
              Version {version}
            </Text>
          ) : null}
        </ScrollView>
        {/* Menu_Expand's thin line at the side: how far down an opened menu you are. */}
        {expanded && contentHeight > viewHeight + 1 ? (
          <View pointerEvents="none" style={[styles.track, { top: s(82), right: s(15.5), backgroundColor: colors.editorial.rule }]}>
            <Animated.View style={[{ backgroundColor: colors.editorial.accent }, thumbStyle]} />
          </View>
        ) : null}
        </View>
      </Animated.View>
    </Modal>
  );
}

/** A Tenor Sans row with an optional chevron (down/up for a category that opens, forward for a link). */
function MenuRow({
  label,
  font,
  chevron,
  expanded,
  sub = false,
  onPress,
}: {
  label: string;
  font: number;
  chevron?: 'down' | 'up' | 'forward';
  expanded?: boolean;
  sub?: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      activeOpacity={0.6}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={[styles.row, { minHeight: Math.max(44, s(sub ? 45.5 : 48.5)) }]}
    >
      <Text
        numberOfLines={2}
        maxFontSizeMultiplier={1.6}
        style={[headingFace, styles.flex, { color: colors.editorial.body, fontSize: font, lineHeight: font * 1.4 }]}
      >
        {label}
      </Text>
      {chevron ? (
        <KitIcon name={chevron === 'forward' ? 'chevron-right' : chevron === 'up' ? 'chevron-up' : 'chevron-down'} size={s(24)} color={colors.editorial.body} style={{ opacity: 0.5 }} />
      ) : null}
    </Touchable>
  );
}

/** The kit's phone / store-locator row: outline icon, then Tenor Sans text in #333. */
function IconRow({ icon, label, font, spaced, onPress }: { icon: IoniconName; label: string; font: number; spaced?: boolean; onPress?: () => void }) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  return (
    <Touchable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={label}
      disabled={!onPress}
      activeOpacity={0.6}
      onPress={onPress}
      style={[styles.row, { minHeight: Math.max(44, s(50.6)), gap: s(16) }]}
    >
      <Ionicons name={icon} size={s(24)} color={colors.editorial.label} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.6}
        style={[headingFace, styles.flex, { color: colors.editorial.label, fontSize: font, letterSpacing: spaced ? font * 0.08 : 0 }]}
      >
        {label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  tabRule: { position: 'absolute', height: StyleSheet.hairlineWidth * 2, opacity: 0.2 },
  tabLine: { position: 'absolute', left: 0, right: 0, height: 8, alignItems: 'center', justifyContent: 'center' },
  tabAccent: { position: 'absolute', left: 0, right: 0, height: 1 },
  track: { position: 'absolute', bottom: 0, width: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
