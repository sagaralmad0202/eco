import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { font, haptics, useAppTheme } from '@/theme';

import { STORE_GUTTER } from './store-shared';

export type StoreTab = 'shop-front' | 'products' | 'store-profile';

const TABS: { key: StoreTab; label: string }[] = [
  { key: 'shop-front', label: 'Shop Front' },
  { key: 'products', label: 'Products' },
  { key: 'store-profile', label: 'Store Profile' },
];

/** Banner height in the design (143) includes a 44-pt status bar; the real inset replaces it. */
const BANNER_BELOW_STATUS_BAR = 99;

type StoreHeaderProps = {
  activeTab: StoreTab;
  onSelectTab: (tab: StoreTab) => void;
  onBack: () => void;
  onSearch: () => void;
};

/**
 * Top of the store front (UIPro "26 Products"): a green banner in the top-right with a curved
 * white shape sweeping across its left, the back and search icons, the store row and the tabs.
 */
export function StoreHeader({ activeTab, onSelectTab, onBack, onSearch }: StoreHeaderProps) {
  const { colors, hitSlop } = useAppTheme();
  const insets = useSafeAreaInsets();
  const bannerHeight = insets.top + BANNER_BELOW_STATUS_BAR;
  const page = colors.background.default;

  return (
    <View>
      {/* ─── Banner ───────────────────────────────────── */}
      <View style={{ height: bannerHeight }}>
        {/* Darkest corner sits behind the white icons (top-right) so they stay legible. */}
        <LinearGradient
          colors={[colors.store.bannerStart, colors.store.bannerEnd]}
          start={{ x: 1, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {/* The curved white shape: a page-coloured block with a big rounded corner. */}
        <View
          style={[styles.sweep, { top: insets.top, backgroundColor: page }]}
          pointerEvents="none"
        />

        <View style={[styles.iconRow, { top: insets.top + 12 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={hitSlop}
            onPress={onBack}
            style={styles.iconBtn}
          >
            <Ionicons name="arrow-back" size={24} color={colors.store.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search products"
            hitSlop={hitSlop}
            onPress={onSearch}
            style={styles.iconBtn}
          >
            <Ionicons name="search" size={24} color={colors.store.onBanner} />
          </Pressable>
        </View>
      </View>

      {/* ─── Store row ────────────────────────────────── */}
      <View style={styles.storeRow}>
        <View style={[styles.logo, { backgroundColor: colors.store.logo }]} accessible={false}>
          <Ionicons name="leaf" size={24} color={colors.store.onLogo} />
        </View>
        <View style={styles.storeText}>
          <Text accessibilityRole="header" numberOfLines={1} style={[styles.storeName, { color: colors.store.ink }]}>
            Eco Official
          </Text>
          <Text style={[styles.verified, { color: colors.store.accent }]}>Verified</Text>
        </View>
      </View>

      {/* ─── Tabs ─────────────────────────────────────── */}
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((tab, index) => {
          const active = tab.key === activeTab;
          return (
            <Fragment key={tab.key}>
              {index > 0 ? <View style={[styles.divider, { backgroundColor: colors.store.divider }]} /> : null}
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  if (active) return;
                  haptics.selection();
                  onSelectTab(tab.key);
                }}
                style={styles.tab}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={[styles.tabText, { color: active ? colors.store.accent : colors.store.ink }]}
                >
                  {tab.label}
                </Text>
                {active ? (
                  <LinearGradient
                    colors={[colors.store.underlineStart, colors.store.underlineEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.underline}
                  />
                ) : (
                  <View style={styles.underlineSpace} />
                )}
              </Pressable>
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sweep: {
    position: 'absolute',
    left: 0,
    bottom: -1,
    width: '48%',
    borderTopRightRadius: 72,
  },
  iconRow: {
    position: 'absolute',
    left: STORE_GUTTER - 10,
    right: STORE_GUTTER - 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  storeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: STORE_GUTTER,
    marginTop: 8,
  },
  logo: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  storeText: { flex: 1, minWidth: 0 },
  storeName: { ...font('semibold'), fontSize: 17, lineHeight: 24 },
  verified: { ...font('regular'), fontSize: 13, lineHeight: 18 },

  tabs: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: STORE_GUTTER - 8,
    marginTop: 20,
  },
  divider: { width: 1, height: 24 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingTop: 8, gap: 8 },
  tabText: { ...font('regular'), fontSize: 15, lineHeight: 20 },
  underline: { width: 64, height: 4, borderRadius: 2 },
  underlineSpace: { height: 4 },
});
