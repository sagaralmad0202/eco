import React, { useMemo, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import { ActionSheet } from '@ant-design/react-native';

import { ScreenHeader } from '@/components/screen-header';
import { Button } from '@/components/ui/button';
import { HeartButton } from '@/components/ui/heart-button';
import { Reveal as FadeIn, RollingText } from '@/components/ui/motion';
import { PressableScale } from '@/components/ui/pressable';
import { Touchable } from '@/components/ui/touchable';
import { duration, font, pressScale, radius, shape, typography, useAppTheme } from '@/theme';

type WishlistItem = {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  price: string;
  image: number;
  rating: string;
  tag?: string;
  liked: boolean;
  colors: string[];
};

const WISHLIST_ITEMS: WishlistItem[] = [
  { id: '1', slug: 'leather-tote-bag', name: 'Leather Tote', subtitle: 'Pink Yarrow', price: '₹85.00', image: require('@/assets/images/p1.webp'), rating: '4.5', tag: 'New in', liked: true, colors: ['#000', '#7B4214'] },
  { id: '2', slug: 'silk-midi-dress', name: 'Silk Midi Dress', subtitle: 'Emerald', price: '₹120.00', image: require('@/assets/images/p2.webp'), rating: '4.7', liked: false, colors: ['#3B9668', '#060A82'] },
  { id: '3', slug: 'denim-jacket', name: 'Denim Jacket', subtitle: 'Light Blue', price: '₹65.00', image: require('@/assets/images/p3.webp'), rating: '4.3', tag: 'New in', liked: true, colors: ['#ADD8E6', '#00008B'] },
  { id: '4', slug: 'cashmere-sweater', name: 'Cashmere Sweater', subtitle: 'Cream', price: '₹150.00', image: require('@/assets/images/p4.webp'), rating: '4.8', liked: false, colors: ['#FC9FAF', '#3B474E'] },
  { id: '5', slug: 'linen-blazer', name: 'Linen Blazer', subtitle: 'Wheat', price: '₹95.00', image: require('@/assets/images/p5.webp'), rating: '4.3', liked: true, colors: ['#F5DEB3', '#808080'] },
  { id: '6', slug: 'velvet-skirt', name: 'Velvet Skirt', subtitle: 'Wine Red', price: '₹55.00', image: require('@/assets/images/p6.webp'), rating: '4.4', liked: true, colors: ['#722F37', '#191970'] },
];

const SORT_OPTIONS = ['Recently saved', 'Price: low to high', 'Price: high to low', 'Highest rated'];
const priceValue = (price: string) => Number(price.replace(/[^\d.-]/g, '')) || 0;

export default function WishlistScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [likedItems, setLikedItems] = useState<Record<string, boolean>>(
    WISHLIST_ITEMS.reduce((acc, item) => ({ ...acc, [item.id]: item.liked }), {})
  );
  const [sortIndex, setSortIndex] = useState(0);
  const contentWidth = Math.min(windowWidth, 720);
  const cardWidth = (contentWidth - 40 - 12) / 2;
  const savedItems = useMemo(() => {
    const saved = WISHLIST_ITEMS.filter(item => likedItems[item.id]);
    if (sortIndex === 1) return [...saved].sort((a, b) => priceValue(a.price) - priceValue(b.price));
    if (sortIndex === 2) return [...saved].sort((a, b) => priceValue(b.price) - priceValue(a.price));
    if (sortIndex === 3) return [...saved].sort((a, b) => Number(b.rating) - Number(a.rating));
    return saved;
  }, [likedItems, sortIndex]);

  // Unsaving lets the heart empty first, then the card leaves and the grid closes up.
  const [leaving, setLeaving] = useState<Record<string, boolean>>({});
  const toggleLike = (id: string) => {
    setLeaving(current => ({ ...current, [id]: true }));
    setTimeout(() => {
      setLikedItems(current => ({ ...current, [id]: false }));
      setLeaving(({ [id]: _done, ...rest }) => rest);
    }, duration.normal);
  };
  const showSort = () => {
    ActionSheet.showActionSheetWithOptions({
      title: 'Sort saved items',
      options: [...SORT_OPTIONS, 'Cancel'],
      cancelButtonIndex: SORT_OPTIONS.length,
      tintColor: colors.text.primary,
      userInterfaceStyle: isDark ? 'dark' : 'light',
    }, index => {
      if (index >= 0 && index < SORT_OPTIONS.length) setSortIndex(index);
    });
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background.canvas }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={[styles.page, { backgroundColor: colors.background.default }]}>
          <ScreenHeader title="Wishlist" />

          <View style={[styles.listHeader, { borderBottomColor: colors.border.default }]}>
            <View style={styles.listHeading}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text.primary }]}>Saved items</Text>
              <View style={[styles.countBadge, { backgroundColor: colors.surface.muted }]}>
                <RollingText style={[styles.countText, { color: colors.text.secondary }]}>{savedItems.length}</RollingText>
              </View>
            </View>
            {savedItems.length > 0 && (
              <Touchable
                accessibilityRole="button"
                accessibilityLabel={`Sort saved items, ${SORT_OPTIONS[sortIndex]}`}
                onPress={showSort}
                activeOpacity={0.7}
                style={styles.sortButton}
              >
                <Ionicons name="swap-vertical-outline" size={16} color={colors.text.primary} />
                <Text style={[styles.sortText, { color: colors.text.primary }]}>{sortIndex === 0 ? 'Sort' : SORT_OPTIONS[sortIndex]}</Text>
                <Ionicons name="chevron-down" size={13} color={colors.text.secondary} />
              </Touchable>
            )}
          </View>

          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 84 }]}
            showsVerticalScrollIndicator={false}
          >
            {savedItems.length > 0 ? (
              <View style={styles.productGrid}>
                {savedItems.map((item, index) => (
                  <FadeIn key={item.id} delay={index * 50} exitLeft layout>
                    <View style={[styles.productCard, { width: cardWidth, backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
                      <PressableScale
                        accessibilityLabel={`View ${item.name}`}
                        scaleTo={pressScale.card}
                        onPress={() => router.push(`/product/${item.slug}` as any)}
                      >
                        <View style={[styles.productImageFrame, { backgroundColor: colors.surface.muted }]}>
                          <Image source={item.image} style={styles.productImage} />
                          {item.tag && (
                            <View style={[styles.productTag, { backgroundColor: colors.surface.default }]}>
                              <Text style={[styles.productTagText, { color: colors.text.primary }]}>{item.tag}</Text>
                            </View>
                          )}
                        </View>
                        <View style={styles.productInfo}>
                          <View style={styles.swatches}>
                            {item.colors.map((color, colorIndex) => (
                              <View key={`${item.id}-${colorIndex}`} style={[styles.swatch, { backgroundColor: color, borderColor: colors.border.strong }]} />
                            ))}
                          </View>
                          <Text style={[styles.productName, { color: colors.text.primary }]} numberOfLines={2}>{item.name}</Text>
                          <View style={styles.productMetaRow}>
                            <Text style={[styles.productSubtitle, { color: colors.text.secondary }]} numberOfLines={1}>{item.subtitle}</Text>
                            <View style={styles.rating}>
                              <AntDesign name="star" size={12} color={colors.commerce.rating} />
                              <Text style={[styles.ratingText, { color: colors.text.secondary }]}>{item.rating}</Text>
                            </View>
                          </View>
                          <Text style={[styles.productPrice, { color: colors.text.primary }]}>{item.price}</Text>
                        </View>
                      </PressableScale>
                      <HeartButton
                        active={!leaving[item.id]}
                        onToggle={() => { if (!leaving[item.id]) toggleLike(item.id); }}
                        accessibilityLabel={`Remove ${item.name} from wishlist`}
                        size="lg"
                        style={styles.saveButton}
                      />
                    </View>
                  </FadeIn>
                ))}
              </View>
            ) : (
              <View style={[styles.emptyState, { backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.surface.muted }]}>
                  <Ionicons name="heart-outline" size={28} color={colors.text.secondary} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>Your wishlist is empty</Text>
                <Text style={[styles.emptyDescription, { color: colors.text.secondary }]}>Save pieces you love and they’ll be waiting here.</Text>
                <Button
                  title="Explore the collection"
                  icon="arrow-forward"
                  iconPosition="trailing"
                  onPress={() => router.push('/shop')}
                />
              </View>
            )}
          </ScrollView>
        </View>
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  listHeader: { minHeight: 58, paddingHorizontal: 20, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  listHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { ...typography.titleSmall },
  countBadge: { minWidth: 24, height: 24, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  countText: { ...typography.labelSmall, ...font('semibold') },
  sortButton: { minHeight: 44, maxWidth: '58%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, paddingLeft: 8 },
  sortText: { flexShrink: 1, ...typography.bodySmall, ...font('medium') },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16 },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', columnGap: 12, rowGap: 16 },
  productCard: { position: 'relative', borderWidth: 1, borderRadius: shape.tile, overflow: 'hidden' },
  productImageFrame: { width: '100%', aspectRatio: 0.92, position: 'relative', overflow: 'hidden' },
  productImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  productTag: { position: 'absolute', top: 10, left: 10, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  productTagText: { ...typography.badge },
  saveButton: { position: 'absolute', top: 8, right: 8 },
  productInfo: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  swatches: { flexDirection: 'row', gap: 5, marginBottom: 8 },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  productName: { minHeight: 40, ...typography.label, ...font('semibold') },
  productMetaRow: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, marginTop: 2 },
  productSubtitle: { flex: 1, minWidth: 0, ...typography.caption },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { ...typography.micro },
  productPrice: { ...typography.price, marginTop: 7 },
  emptyState: { minHeight: 300, paddingHorizontal: 24, paddingVertical: 32, alignItems: 'center', justifyContent: 'center', borderRadius: shape.card, borderWidth: 1 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { ...typography.title, textAlign: 'center' },
  emptyDescription: { maxWidth: 270, ...typography.body, textAlign: 'center', marginTop: 7, marginBottom: 20 },
});
