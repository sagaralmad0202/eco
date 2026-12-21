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
        style={[styles.sheet, { backgroundColor: colors.editorial.footer, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }, sheetStyle]}
      >
        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          activeOpacity={0.6}
          onPress={onClose}
          style={[styles.close, { marginLeft: s(16) - 12, marginTop: s(4) }]}
        >
          <Ionicons name="close-outline" size={Math.max(26, s(28))} color={ink} />
        </Touchable>

        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + s(32) }} showsVerticalScrollIndicator={false}>
          {/* Department tabs over a thin rule; the active one is dark with a diamond under it. */}
          <View style={{ marginHorizontal: gutter }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ gap: s(28) }}>
              {tree.map((dept) => {
                const selected = dept.slug === active?.slug;
                return (
                  <Touchable
                    key={dept.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    accessibilityLabel={dept.name}
                    activeOpacity={0.7}
                    onPress={() => {
                      haptics.selection();
                      setActiveSlug(dept.slug);
                      setExpanded(null);
                    }}
                    style={styles.tab}
                  >
                    <Text
                      maxFontSizeMultiplier={1.4}
                      style={[headingFace, { color: selected ? ink : grey, fontSize: tabFont, lineHeight: tabFont * 1.6, letterSpacing: tabFont * 0.28 }]}
                    >
                      {dept.name.toUpperCase()}
                    </Text>
                    <Diamond size={5} color={selected ? colors.editorial.accent : 'transparent'} style={styles.tabMarker} />
                  </Touchable>
                );
              })}
            </ScrollView>
            <View style={[styles.hairline, { backgroundColor: colors.editorial.rule }]} />
          </View>

          {/* Rows: new in this department, then each category; a category opens to its sub-categories. */}
          <View style={{ marginTop: s(12), paddingHorizontal: gutter }}>
            <MenuRow label="New" font={rowFont} onPress={() => go(shop({ collection: 'new-arrivals', category: active?.slug ?? 'all' }))} />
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
                    <View style={{ paddingLeft: s(17), paddingBottom: s(4) }}>
                      <MenuRow label={`All ${cat.name}`} font={fs(15)} muted onPress={() => go(shop({ category: cat.slug }))} />
                      {cat.children.map((sub) => (
                        <MenuRow key={sub.id} label={sub.name} font={fs(15)} muted onPress={() => go(shop({ category: sub.slug }))} />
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

          {/* Icon rows, as the kit's phone and store rows. */}
          <View style={{ marginTop: s(24), paddingHorizontal: gutter }}>
            {SUPPORT_PHONE ? (
              <IconRow
                icon="call-outline"
                label={SUPPORT_PHONE}
                font={rowFont}
                onPress={SUPPORT_IS_PLACEHOLDER.phone ? undefined : () => void Linking.openURL(`tel:${SUPPORT_PHONE.replace(/[^+\d]/g, '')}`)}
              />
            ) : null}
            <IconRow icon="storefront-outline" label="Eco store" font={rowFont} onPress={() => go('/products')} />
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

          <View style={{ alignItems: 'center', marginTop: s(28), gap: s(16) }}>
            <DiamondRule color={colors.editorial.rule} />
            <SocialIcons />
            {version ? (
              <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: grey, fontSize: fs(11) }]}>
                Version {version}
              </Text>
            ) : null}
          </View>
        </ScrollView>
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
  muted = false,
  onPress,
}: {
  label: string;
  font: number;
  chevron?: 'down' | 'up' | 'forward';
  expanded?: boolean;
  muted?: boolean;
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
      style={[styles.row, { minHeight: Math.max(44, s(46)) }]}
    >
      <Text
        numberOfLines={2}
        maxFontSizeMultiplier={1.6}
        style={[headingFace, styles.flex, { color: muted ? colors.editorial.body : colors.editorial.ink, fontSize: font, lineHeight: font * 1.4 }]}
      >
        {label}
      </Text>
      {chevron ? (
        <Ionicons
          name={chevron === 'down' ? 'chevron-down-outline' : chevron === 'up' ? 'chevron-up-outline' : 'chevron-forward-outline'}
          size={Math.max(18, s(20))}
          color={colors.editorial.muted}
        />
      ) : null}
    </Touchable>
  );
}

/** The kit's phone / store-locator row: outline icon, then Tenor Sans text in #333. */
function IconRow({ icon, label, font, onPress }: { icon: IoniconName; label: string; font: number; onPress?: () => void }) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  return (
    <Touchable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={label}
      disabled={!onPress}
      activeOpacity={0.6}
      onPress={onPress}
      style={[styles.row, { minHeight: Math.max(44, s(46)), gap: s(14) }]}
    >
      <Ionicons name={icon} size={Math.max(20, s(22))} color={colors.editorial.body} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.6}
        style={[headingFace, styles.flex, { color: colors.editorial.body, fontSize: font, letterSpacing: 0.5 }]}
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
  tab: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingTop: 6 },
  tabMarker: { marginTop: 6, marginBottom: -3 },
  hairline: { height: StyleSheet.hairlineWidth * 2 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
