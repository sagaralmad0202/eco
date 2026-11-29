import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ActionSheet, Card, InputItem, Toast } from '@ant-design/react-native';

import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import { productsApi, type CardProduct, type CategoryItem } from '@/services/products-api';
import { QuickAddButton } from '@/components/product/QuickAddButton';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { HeartButton } from '@/components/ui/heart-button';
import { IconButton } from '@/components/ui/icon-button';
import { PressableScale } from '@/components/ui/pressable';
import { FadeImage } from '@/components/ui/fade-image';
import { Reveal, staggerDelay } from '@/components/ui/motion';
import { Touchable } from '@/components/ui/touchable';
import { font, pressScale, shape, typography, useAppTheme } from '@/theme';

// The installed Ant Design declaration omits the children rendered by Card.Body.
const CardBody = Card.Body as React.ComponentType<
  React.PropsWithChildren<React.ComponentProps<typeof Card.Body>>
>;

const LOCAL_ASSETS_MAP: Record<string, ImageSourcePropType> = {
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

const INITIAL_SHOP_PRODUCTS: CardProduct[] = [
  { id: '1', slug: 'leather-tote-bag', name: 'Leather Tote Bag', price: '₹85.00', oldPrice: '₹99.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p1.webp', subtitle: 'Pink Yarrow', tag: 'New', colors: ['#000000', '#7B4214'], rating: '4.5', category: 'Bags', categorySlug: 'bags', inStock: true },
  { id: '2', slug: 'silk-midi-dress', name: 'Silk Midi Dress', price: '₹120.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p2.webp', subtitle: 'Emerald Green', tag: 'Hot 🔥', colors: ['#3B9668', '#060A82'], rating: '4.7', category: 'Women', categorySlug: 'women', inStock: true },
  { id: '3', slug: 'denim-jacket', name: 'Denim Jacket', price: '₹65.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p3.webp', subtitle: 'Light Blue', tag: 'New', colors: ['#ADD8E6', '#000000'], rating: '4.3', category: 'Jackets', categorySlug: 'jackets', inStock: true },
  { id: '4', slug: 'cashmere-sweater', name: 'Cashmere Sweater', price: '₹150.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p4.webp', subtitle: 'Cream', colors: ['#3B474E', '#FC9FAF'], rating: '4.8', category: 'Men', categorySlug: 'men', inStock: true },
  { id: '5', slug: 'linen-blazer', name: 'Linen Blazer', price: '₹95.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p5.webp', subtitle: 'Beige', tag: 'New', colors: ['#F5DEB3', '#808080'], rating: '4.4', category: 'Men', categorySlug: 'men', inStock: true },
  { id: '6', slug: 'velvet-skirt', name: 'Velvet Skirt', price: '₹55.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p6.webp', subtitle: 'Wine Red', tag: 'Hot 🔥', colors: ['#722F37', '#191970'], rating: '4.6', category: 'Women', categorySlug: 'women', inStock: true },
  { id: '7', slug: 'sunrise-on-the-red-sand-dunes', name: 'Sunrise On The Red Sand Dunes', price: '₹180.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p7.webp', subtitle: 'Eau de Parfum', tag: 'New', colors: ['#D4AF37', '#A0522D'], rating: '4.9', category: 'Fragrance', categorySlug: 'fragrance', inStock: true },
  { id: '8', slug: 'zara-lisboa-seoul', name: 'Zara Lisboa & Seoul', price: '₹45.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p8.webp', subtitle: 'Eau de Toilette', colors: ['#1E40AF', '#4B0082'], rating: '4.5', category: 'Fragrance', categorySlug: 'fragrance', inStock: true },
  { id: '9', slug: 'quilted-chain-shoulder-bag', name: 'Quilted Chain Shoulder Bag', price: '₹175.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p1.webp', subtitle: 'Black Quilted', tag: 'New', colors: ['#000000', '#D4AF37'], rating: '4.7', category: 'Bags', categorySlug: 'bags', inStock: true },
  { id: '10', slug: 'designer-petite-mini-handbag', name: 'Designer Petite Mini Handbag', price: '₹110.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p2.webp', subtitle: 'Rose Gold', tag: 'Hot 🔥', colors: ['#B76E79', '#FFFFFF'], rating: '4.6', category: 'Bags', categorySlug: 'bags', inStock: true },
  { id: '11', slug: 'active-utility-belt-bag', name: 'Active Utility Belt Bag', price: '₹58.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p5.webp', subtitle: 'Forest Green', colors: ['#1B4D3E', '#000000'], rating: '4.4', category: 'Bags', categorySlug: 'bags', inStock: true },
  { id: '12', slug: 'drawstring-leather-bucket-bag', name: 'Drawstring Leather Bucket Bag', price: '₹135.00', image: 'https://br-muddy-band-ayomzhrn.storage.c-5.us-east-2.aws.neon.tech/images/products/p3.webp', subtitle: 'Tan Saddle', colors: ['#C19A6B', '#3E2723'], rating: '4.8', category: 'Bags', categorySlug: 'bags', inStock: true },
];

const INITIAL_CATEGORIES: CategoryItem[] = [
  { id: 'all', name: 'All', slug: 'all', emoji: '✨' },
  { id: 'women', name: 'Women', slug: 'women', emoji: '👗' },
  { id: 'men', name: 'Men', slug: 'men', emoji: '👔' },
  { id: 'bags', name: 'Bags', slug: 'bags', emoji: '👜' },
  { id: 'jackets', name: 'Jackets', slug: 'jackets', emoji: '🧥' },
  { id: 'fragrance', name: 'Fragrance', slug: 'fragrance', emoji: '🌸' },
];

const SORT_OPTIONS = ['Default order', 'Price: low to high', 'Price: high to low', 'Highest rated'];
const priceValue = (price: string) => Number(price.replace(/[^\d.-]/g, '')) || 0;

function ProductImage({ imageUrl, slug, style }: {
  imageUrl?: string;
  slug: string;
  style: StyleProp<ImageStyle>;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [imageUrl]);
  const fallback = LOCAL_ASSETS_MAP[slug] || LOCAL_ASSETS_MAP['1'];
  return <FadeImage source={!imageUrl || failed ? fallback : { uri: imageUrl }}
    style={style} resizeMode="cover" onError={() => setFailed(true)} />;
}

function ShopProductCard({ product, width, saved, onSave }: {
  product: CardProduct;
  width: number;
  saved: boolean;
  onSave: () => void;
}) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const tag = product.tag?.replace('🔥', '').replace(/hot/i, 'Popular').trim();

  return (
    <Card style={[styles.productCard, { width, backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
      <CardBody style={styles.cardBody}>
        <PressableScale
          accessibilityLabel={`View ${product.name}, ${product.price}`}
          scaleTo={pressScale.card}
          style={styles.productLink}
          onPress={() => router.push(`/product/${product.slug || product.id}` as any)}>
          <View style={[styles.productImageFrame, { backgroundColor: colors.surface.muted }]}>
            <ProductImage imageUrl={product.image} slug={product.slug} style={styles.productImage} />
            {!!tag && <View style={[styles.productTag, { backgroundColor: colors.surface.default }]}>
              <Text style={[styles.productTagText, { color: colors.text.primary }]}>{tag}</Text>
            </View>}
          </View>
          <View style={styles.productInfo}>
            <View style={styles.swatches} accessible={false}>
              {product.colors.map((color, index) => <View key={`${color}-${index}`}
                style={[styles.swatch, { backgroundColor: color, borderColor: colors.border.strong }]} />)}
            </View>
            <Text style={[styles.productName, { color: colors.text.primary }]} numberOfLines={2}>{product.name}</Text>
            <View style={styles.productDetails}>
              <Text style={[styles.productSubtitle, { color: colors.text.secondary }]} numberOfLines={1}>{product.subtitle}</Text>
              {Number(product.rating) > 0 && <View style={styles.rating} accessible accessibilityLabel={`Rated ${product.rating} out of 5`}>
                <Ionicons name="star" size={11} color={colors.commerce.rating} />
                <Text style={[styles.ratingText, { color: colors.text.secondary }]}>{product.rating}</Text>
              </View>}
            </View>
          </View>
        </PressableScale>
        <HeartButton
          active={saved}
          onToggle={onSave}
          accessibilityLabel={`${saved ? 'Remove' : 'Save'} ${product.name} ${saved ? 'from' : 'to'} wishlist`}
          style={styles.saveButton}
        />
        <View style={styles.productFooter}>
          <View style={styles.productPrices}>
            <Text style={[styles.price, { color: colors.text.primary }]}>{product.price}</Text>
            {!!product.oldPrice && <Text style={[styles.oldPrice, { color: colors.text.tertiary }]}>{product.oldPrice}</Text>}
          </View>
          <QuickAddButton product={product} />
        </View>
      </CardBody>
    </Card>
  );
}

export default function ShopScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { cartCount } = useCart();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(width, 720);
  const cardWidth = (contentWidth - 56) / 2;
  const mounted = useRef(false);
  const productList = useRef<FlatList<CardProduct>>(null);
  // `/shop?category=women` (e.g. from the home menu) preselects that category.
  const { category: categoryParam } = useLocalSearchParams<{ category?: string }>();
  const [activeFilter, setActiveFilter] = useState(categoryParam || 'all');
  useEffect(() => {
    if (categoryParam) setActiveFilter(categoryParam);
  }, [categoryParam]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortIndex, setSortIndex] = useState(0);
  const [searchFocused, setSearchFocused] = useState(false);
  const [likedItems, setLikedItems] = useState<Record<string, boolean>>({});
  const [products, setProducts] = useState<CardProduct[]>(INITIAL_SHOP_PRODUCTS);
  const [categories, setCategories] = useState<CategoryItem[]>(INITIAL_CATEGORIES);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const [catalog, categoryList] = await Promise.allSettled([
      productsApi.list({ limit: 30 }), productsApi.listCategories(),
    ]);
    if (!mounted.current) return false;
    if (catalog.status === 'fulfilled' && catalog.value.items.length) setProducts(catalog.value.items);
    if (categoryList.status === 'fulfilled' && categoryList.value.length) setCategories(categoryList.value);
    return catalog.status === 'fulfilled';
  }, []);

  useEffect(() => {
    mounted.current = true;
    void loadData().finally(() => { if (mounted.current) setIsLoading(false); });
    return () => { mounted.current = false; };
  }, [loadData]);

  const refresh = async () => {
    setIsRefreshing(true);
    const success = await loadData();
    if (mounted.current) {
      setIsRefreshing(false);
      if (!success) Toast.info('Could not refresh products. Pull down to try again.', 2);
    }
  };

  const filters = useMemo(() => [
    { name: 'All', slug: 'all' },
    ...categories.filter(category => category.slug !== 'all' && !['all', 'all items'].includes(category.name.toLowerCase())),
  ], [categories]);

  const visibleProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const category = activeFilter.toLowerCase();
    const filtered = products.filter(product => {
      const matchesCategory = category === 'all' || product.categorySlug.toLowerCase() === category || product.category.toLowerCase() === category;
      const matchesQuery = !query || `${product.name} ${product.subtitle} ${product.category}`.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
    if (sortIndex === 1) return filtered.sort((a, b) => priceValue(a.price) - priceValue(b.price));
    if (sortIndex === 2) return filtered.sort((a, b) => priceValue(b.price) - priceValue(a.price));
    if (sortIndex === 3) return filtered.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    return filtered;
  }, [products, activeFilter, searchQuery, sortIndex]);

  useEffect(() => {
    productList.current?.scrollToOffset({ offset: 0, animated: false });
  }, [activeFilter, searchQuery, sortIndex]);

  const showSort = () => {
    Keyboard.dismiss();
    ActionSheet.showActionSheetWithOptions({
      title: 'Sort products',
      options: [...SORT_OPTIONS, 'Cancel'],
      cancelButtonIndex: SORT_OPTIONS.length,
      tintColor: colors.text.primary,
      userInterfaceStyle: isDark ? 'dark' : 'light',
    }, index => {
      if (index >= 0 && index < SORT_OPTIONS.length) setSortIndex(index);
    });
  };

  const toggleLike = (id: string) => setLikedItems(current => ({ ...current, [id]: !current[id] }));
  const clearFilters = () => {
    setSearchQuery('');
    setActiveFilter('all');
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background.default }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.page}>
        <View style={[styles.header, { borderBottomColor: colors.border.subtle }]}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[styles.title, { color: colors.text.primary }]}>Shop</Text>
          <IconButton
            icon="bag-handle-outline"
            accessibilityLabel={`Open bag, ${cartCount} items`}
            size="lg"
            badge={cartCount}
            disabled={authLoading}
            onPress={() => router.push(isAuthenticated ? '/bag' : '/login')}
          />
        </View>

        <View style={styles.searchArea}>
          <View style={[styles.searchFrame, { borderColor: searchFocused ? colors.border.focus : colors.border.default, backgroundColor: colors.surface.default }]}>
            <InputItem
              last clear labelNumber={1.4}
              accessibilityLabel="Search products"
              placeholder="Search products"
              placeholderTextColor={colors.text.tertiary}
              value={searchQuery}
              onChange={setSearchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={Keyboard.dismiss}
              styles={{ container: styles.searchInputContainer, input: { color: colors.text.primary, fontSize: typography.bodyLarge.fontSize } }}>
              <Ionicons name="search-outline" size={20} color={colors.icon.secondary} />
            </InputItem>
          </View>
        </View>

        <View style={styles.filterArea}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.filterRow}>
            {filters.map(filter => {
              const selected = [filter.slug.toLowerCase(), filter.name.toLowerCase()].includes(activeFilter.toLowerCase());
              return (
                <Chip
                  key={filter.slug}
                  label={filter.name}
                  selected={selected}
                  accessibilityLabel={`Filter ${filter.name}`}
                  onPress={() => setActiveFilter(filter.slug)}
                />
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.resultsHeader}>
          <View style={styles.resultStatus}>
            <Text accessibilityLiveRegion="polite" style={[styles.resultsCount, { color: colors.text.secondary }]}>{visibleProducts.length} {visibleProducts.length === 1 ? 'product' : 'products'}</Text>
            {isLoading && <ActivityIndicator size="small" color={colors.icon.secondary} accessibilityLabel="Updating products" />}
          </View>
          <Touchable accessibilityRole="button" accessibilityLabel={`Sort products, ${SORT_OPTIONS[sortIndex]}`} activeOpacity={0.65} onPress={showSort} style={styles.sortButton}>
            <Ionicons name="swap-vertical-outline" size={16} color={colors.icon.primary} />
            <Text style={[styles.sortLabel, { color: colors.text.primary }]}>{sortIndex === 0 ? 'Sort' : SORT_OPTIONS[sortIndex]}</Text>
            <Ionicons name="chevron-down" size={12} color={colors.icon.secondary} />
          </Touchable>
        </View>

        <FlatList
          ref={productList}
          data={visibleProducts}
          keyExtractor={product => product.id}
          numColumns={2}
          renderItem={({ item, index }) => (
            // Cards rise in row by row; new results fade in when the filter or search changes.
            <Reveal delay={staggerDelay(Math.floor(index / 2) % 4, 60)}>
              <ShopProductCard product={item} width={cardWidth} saved={!!likedItems[item.id]} onSave={() => toggleLike(item.id)} />
            </Reveal>
          )}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.productRow}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.text.primary} colors={[colors.action.primary]} progressBackgroundColor={colors.surface.raised} />}
          ListEmptyComponent={<View style={styles.empty}>
            <Ionicons name="search-outline" size={32} color={colors.icon.tertiary} />
            <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>No products found</Text>
            <Text style={[styles.emptyDescription, { color: colors.text.secondary }]}>{searchQuery.trim() ? `Try a different search or category for “${searchQuery.trim()}”.` : 'Try another category to explore the collection.'}</Text>
            <Button title="Clear filters" size="md" onPress={clearFilters} style={styles.resetButton} />
          </View>}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  header: {
    minHeight: 62,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { ...typography.display },
  searchArea: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 20 },
  searchFrame: { minHeight: 52, borderWidth: 1, borderRadius: shape.input, overflow: 'hidden' },
  searchInputContainer: { height: 52, borderBottomWidth: 0, marginLeft: 0, paddingLeft: 16, paddingRight: 16 },
  filterArea: { marginBottom: 14 },
  filterRow: { paddingHorizontal: 20, paddingVertical: 4, alignItems: 'center', gap: 8 },
  resultsHeader: { minHeight: 50, paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  resultStatus: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultsCount: { ...typography.caption },
  sortButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  sortLabel: { ...typography.labelSmall },
  listContent: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 28, flexGrow: 1, rowGap: 20 },
  productRow: { gap: 16, alignItems: 'stretch' },
  productCard: { overflow: 'hidden', paddingBottom: 0, borderWidth: 1 },
  cardBody: { borderTopWidth: 0, paddingVertical: 0 },
  productLink: { flexGrow: 1 },
  productImageFrame: { width: '100%', aspectRatio: 1, position: 'relative' },
  productImage: { width: '100%', height: '100%' },
  productTag: { position: 'absolute', top: 10, left: 10, paddingVertical: 3, paddingHorizontal: 7, borderRadius: 6, maxWidth: '62%' },
  productTagText: { ...typography.badge },
  saveButton: { position: 'absolute', top: 8, right: 8 },
  productInfo: { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 6 },
  swatches: { flexDirection: 'row', gap: 5, marginBottom: 10 },
  swatch: { width: 10, height: 10, borderRadius: 5, borderWidth: 1 },
  productName: { ...typography.label, ...font('semibold') },
  productDetails: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 4 },
  productSubtitle: { flex: 1, ...typography.caption },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { ...typography.labelSmall },
  productFooter: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  productPrices: { flex: 1, justifyContent: 'center', gap: 2 },
  price: { ...typography.priceSmall },
  oldPrice: { ...typography.caption, textDecorationLine: 'line-through' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: 20 },
  emptyTitle: { ...typography.titleLarge, marginTop: 16 },
  emptyDescription: { ...typography.body, textAlign: 'center', marginTop: 8, maxWidth: 280 },
  resetButton: { marginTop: 24, alignSelf: 'center' },
});
