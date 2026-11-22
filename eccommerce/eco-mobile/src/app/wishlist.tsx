import React, { useMemo, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import { ActionSheet } from '@ant-design/react-native';
import { ThemeProvider } from '@ant-design/react-native/lib/style';

import { ScreenHeader } from '@/components/screen-header';
import { Reveal as FadeIn } from '@/components/ui/motion';
import { useTheme } from '@/hooks/use-theme';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';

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
  const theme = useTheme();
  const ui = useStorefrontTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const isLight = theme.background === '#F8F7F4';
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

  const toggleLike = (id: string) => setLikedItems(current => ({ ...current, [id]: !current[id] }));
  const showSort = () => {
    ActionSheet.showActionSheetWithOptions({
      title: 'Sort saved items',
      options: [...SORT_OPTIONS, 'Cancel'],
      cancelButtonIndex: SORT_OPTIONS.length,
      tintColor: ui.color_text_base,
      userInterfaceStyle: isLight ? 'light' : 'dark',
    }, index => {
      if (index >= 0 && index < SORT_OPTIONS.length) setSortIndex(index);
    });
  };

  return (
    <ThemeProvider value={ui}>
      <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <StatusBar style={isLight ? 'dark' : 'light'} />
        <View style={[styles.page, { backgroundColor: theme.backgroundElement }]}>
          <ScreenHeader title="Wishlist" />

          <View style={[styles.listHeader, { borderBottomColor: ui.border_color_base }]}>
            <View style={styles.listHeading}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: ui.color_text_base }]}>Saved items</Text>
              <View style={[styles.countBadge, { backgroundColor: ui.fill_tap }]}>
                <Text style={[styles.countText, { color: ui.color_text_caption }]}>{savedItems.length}</Text>
              </View>
            </View>
            {savedItems.length > 0 && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Sort saved items, ${SORT_OPTIONS[sortIndex]}`}
                onPress={showSort}
                activeOpacity={0.7}
                style={styles.sortButton}
              >
                <Ionicons name="swap-vertical-outline" size={16} color={ui.color_text_base} />
                <Text style={[styles.sortText, { color: ui.color_text_base }]}>{sortIndex === 0 ? 'Sort' : SORT_OPTIONS[sortIndex]}</Text>
                <Ionicons name="chevron-down" size={13} color={ui.color_text_caption} />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 84 }]}
            showsVerticalScrollIndicator={false}
          >
            {savedItems.length > 0 ? (
              <View style={styles.productGrid}>
                {savedItems.map((item, index) => (
                  <FadeIn key={item.id} delay={index * 50}>
                    <View style={[styles.productCard, { width: cardWidth, backgroundColor: ui.fill_base, borderColor: ui.border_color_base }]}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`View ${item.name}`}
                        activeOpacity={0.85}
                        onPress={() => router.push(`/product/${item.slug}` as any)}
                      >
                        <View style={[styles.productImageFrame, { backgroundColor: ui.fill_tap }]}>
                          <Image source={item.image} style={styles.productImage} />
                          {item.tag && (
                            <View style={[styles.productTag, { backgroundColor: ui.fill_base }]}>
                              <Text style={[styles.productTagText, { color: ui.color_text_base }]}>{item.tag}</Text>
                            </View>
                          )}
                        </View>
                        <View style={styles.productInfo}>
                          <View style={styles.swatches}>
                            {item.colors.map((color, colorIndex) => (
                              <View key={`${item.id}-${colorIndex}`} style={[styles.swatch, { backgroundColor: color }]} />
                            ))}
                          </View>
                          <Text style={[styles.productName, { color: ui.color_text_base }]} numberOfLines={2}>{item.name}</Text>
                          <View style={styles.productMetaRow}>
                            <Text style={[styles.productSubtitle, { color: ui.color_text_caption }]} numberOfLines={1}>{item.subtitle}</Text>
                            <View style={styles.rating}>
                              <AntDesign name="star" size={12} color="#B77912" />
                              <Text style={[styles.ratingText, { color: ui.color_text_caption }]}>{item.rating}</Text>
                            </View>
                          </View>
                          <Text style={[styles.productPrice, { color: ui.color_text_base }]}>{item.price}</Text>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.name} from wishlist`}
                        accessibilityHint="Removes this item from your saved items"
                        accessibilityState={{ selected: true }}
                        onPress={() => toggleLike(item.id)}
                        activeOpacity={0.75}
                        style={[styles.saveButton, { backgroundColor: ui.fill_base }]}
                      >
                        <AntDesign name="heart" size={18} color="#C53543" />
                      </TouchableOpacity>
                    </View>
                  </FadeIn>
                ))}
              </View>
            ) : (
              <View style={[styles.emptyState, { backgroundColor: ui.fill_base, borderColor: ui.border_color_base }]}>
                <View style={[styles.emptyIcon, { backgroundColor: ui.fill_tap }]}>
                  <Ionicons name="heart-outline" size={28} color={ui.color_text_caption} />
                </View>
                <Text style={[styles.emptyTitle, { color: ui.color_text_base }]}>Your wishlist is empty</Text>
                <Text style={[styles.emptyDescription, { color: ui.color_text_caption }]}>Save pieces you love and they’ll be waiting here.</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => router.push('/shop')}
                  activeOpacity={0.85}
                  style={[styles.browseButton, { backgroundColor: ui.brand_primary }]}
                >
                  <Text style={[styles.browseButtonText, { color: ui.color_text_base_inverse }]}>Explore the collection</Text>
                  <AntDesign name="arrow-right" size={15} color={ui.color_text_base_inverse} />
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </SafeAreaView>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  listHeader: { minHeight: 58, paddingHorizontal: 20, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  listHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  countBadge: { minWidth: 24, height: 24, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  countText: { fontSize: 12, lineHeight: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  sortButton: { minHeight: 44, maxWidth: '58%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, paddingLeft: 8 },
  sortText: { flexShrink: 1, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16 },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', columnGap: 12, rowGap: 16 },
  productCard: { position: 'relative', borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  productImageFrame: { width: '100%', aspectRatio: 0.92, position: 'relative', overflow: 'hidden' },
  productImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  productTag: { position: 'absolute', top: 10, left: 10, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  productTagText: { fontSize: 9, lineHeight: 12, fontWeight: '600', letterSpacing: 0.55, textTransform: 'uppercase' },
  saveButton: { position: 'absolute', top: 8, right: 8, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  productInfo: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  swatches: { flexDirection: 'row', gap: 5, marginBottom: 8 },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
  productName: { minHeight: 40, fontSize: 14, lineHeight: 19, fontWeight: '600', letterSpacing: -0.15 },
  productMetaRow: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, marginTop: 2 },
  productSubtitle: { flex: 1, minWidth: 0, fontSize: 11, lineHeight: 16 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontSize: 11, lineHeight: 15, fontWeight: '500', fontVariant: ['tabular-nums'] },
  productPrice: { fontSize: 15, lineHeight: 21, fontWeight: '600', marginTop: 7, fontVariant: ['tabular-nums'] },
  emptyState: { minHeight: 300, paddingHorizontal: 24, paddingVertical: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 20, borderWidth: 1 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', textAlign: 'center' },
  emptyDescription: { maxWidth: 270, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 7, marginBottom: 20 },
  browseButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 18, borderRadius: 14 },
  browseButtonText: { fontSize: 14, fontWeight: '600' },
});
