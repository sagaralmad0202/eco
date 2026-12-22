import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Skeleton, Bone } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { haptics, useAppTheme } from '@/theme';
import type { CardProduct } from '@/services/products-api';

import { EditorialProductCard } from './editorial-product-card';
import { KitIcon } from './kit-icon';
import { Diamond, headingFace, SectionTitle, useEditorialLayout } from './primitives';

export type ArrivalTab = { slug: string; name: string };

type NewArrivalsProps = {
  /** "All" plus the catalogue's departments (the kit's All · Apparel · Dress · Tshirt · Bag). */
  tabs: ArrivalTab[];
  activeTab: string;
  onSelectTab: (slug: string) => void;
  products: CardProduct[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenProduct: (product: CardProduct) => void;
  onExploreMore: () => void;
};

const IMAGE_RATIO = 200 / 165;

/** Kit "New Arrival": department tabs, a 2 × 2 grid of the newest styles, "Explore more". */
export function NewArrivals({
  tabs,
  activeTab,
  onSelectTab,
  products,
  loading,
  error,
  onRetry,
  onOpenProduct,
  onExploreMore,
}: NewArrivalsProps) {
  const { colors } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  const columnGap = s(13);
  const cardWidth = Math.floor((width - gutter * 2 - columnGap) / 2);
  const tabFont = fs(14);

  return (
    <View style={{ paddingTop: s(8), paddingBottom: s(23) }}>
      <SectionTitle ruleTop={32.6}>New Arrival</SectionTitle>

      {/* Scrolls sideways when the departments (or a large text size) don't fit the width. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        contentContainerStyle={[styles.tabs, { paddingHorizontal: gutter, minWidth: width, gap: s(26), marginTop: s(14.2) }]}
      >
        {tabs.map((tab) => {
          const selected = tab.slug === activeTab;
          return (
            <Touchable
              key={tab.slug}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={tab.name}
              activeOpacity={0.7}
              onPress={() => {
                if (selected) return;
                haptics.selection();
                onSelectTab(tab.slug);
              }}
              hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
              style={{ minHeight: s(36), alignItems: 'center', paddingTop: s(9.2) }}
            >
              <Text
                maxFontSizeMultiplier={1.4}
                style={[
                  styles.tabText,
                  { fontSize: tabFont, lineHeight: tabFont * 1.08, color: selected ? colors.editorial.tabActive : colors.editorial.muted, opacity: selected ? 1 : 0.8 },
                ]}
              >
                {tab.name}
              </Text>
              <Diamond size={4} color={selected ? colors.editorial.accent : 'transparent'} style={{ marginTop: s(3.2) }} />
            </Touchable>
          );
        })}
      </ScrollView>

      <View style={{ paddingHorizontal: gutter, marginTop: s(13) }}>
        {loading && products.length === 0 ? (
          <Skeleton label="Loading new arrivals">
            <View style={[styles.grid, { gap: columnGap }]}>
              {[0, 1, 2, 3].map((key) => (
                <View key={key} style={{ width: cardWidth, gap: 8, marginBottom: s(12) }}>
                  <Bone width={cardWidth} height={cardWidth * IMAGE_RATIO} />
                  <Bone width={cardWidth * 0.8} height={12} style={styles.center} />
                  <Bone width={cardWidth * 0.35} height={14} style={styles.center} />
                </View>
              ))}
            </View>
          </Skeleton>
        ) : error && products.length === 0 ? (
          <View style={styles.message}>
            <Ionicons name="cloud-offline-outline" size={28} color={colors.editorial.muted} />
            <Text maxFontSizeMultiplier={1.6} style={[styles.messageText, { color: colors.editorial.body, fontSize: fs(15), lineHeight: fs(15) * 1.5 }]}>
              New arrivals couldn’t load. Check your connection and try again.
            </Text>
            <Touchable
              accessibilityRole="button"
              accessibilityLabel="Try again"
              activeOpacity={0.7}
              onPress={onRetry}
              style={[styles.outline, { borderColor: colors.editorial.rule, minHeight: 44, paddingHorizontal: s(20) }]}
            >
              <Text maxFontSizeMultiplier={1.4} style={[styles.outlineText, { color: colors.editorial.ink, fontSize: fs(14) }]}>
                TRY AGAIN
              </Text>
            </Touchable>
          </View>
        ) : products.length === 0 ? (
          <View style={styles.message}>
            <Text maxFontSizeMultiplier={1.6} style={[styles.messageText, { color: colors.editorial.body, fontSize: fs(15), lineHeight: fs(15) * 1.5 }]}>
              Nothing new here yet. Try another department.
            </Text>
          </View>
        ) : (
          <View style={[styles.grid, { columnGap, rowGap: s(9.8), opacity: loading ? 0.5 : 1 }]}>
            {products.slice(0, 4).map((product) => (
              <EditorialProductCard
                key={product.id}
                product={product}
                width={cardWidth}
                imageRatio={IMAGE_RATIO}
                nameSize={12}
                variant="home"
                onOpen={onOpenProduct}
              />
            ))}
          </View>
        )}
      </View>

      <OutlineButton label="Explore more" onPress={onExploreMore} />
    </View>
  );
}

/** Kit outline button with the forward arrow ("EXPLORE MORE →"). */
export function OutlineButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={label}
      activeOpacity={0.7}
      onPress={onPress}
      style={[
        styles.outline,
        { borderColor: colors.editorial.rule, marginTop: s(26), minWidth: s(225), minHeight: s(40) },
      ]}
    >
      <Text maxFontSizeMultiplier={1.4} style={[styles.outlineText, { color: colors.editorial.ink, fontSize: fs(16), letterSpacing: 0 }]}>
        {label.toUpperCase()}
      </Text>
      <KitIcon name="arrow-right" size={s(24)} color={colors.editorial.ink} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start' },
  tabText: { ...headingFace, letterSpacing: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  center: { alignSelf: 'center' },
  message: { alignItems: 'center', gap: 12, paddingVertical: 32, paddingHorizontal: 16 },
  outline: {
    alignSelf: 'center',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 30,
    paddingVertical: 8,
  },
  messageText: { ...headingFace, textAlign: 'center' },
  outlineText: { ...headingFace, letterSpacing: 1, lineHeight: 24 },
});
