import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Toast } from '@ant-design/react-native';
import { ThemeProvider } from '@ant-design/react-native/lib/style';

import { useTheme } from '@/hooks/use-theme';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import {
  productsApi,
  BackendProduct,
  ProductVariant,
  COLOUR_HEX,
  PRODUCT_METADATA_MAP,
} from '@/services/products-api';
import { wishlistApi } from '@/services/wishlist-api';

import ProductGallery from '@/components/product/ProductGallery';
import PolicyCards from '@/components/product/PolicyCards';
import SizeChartModal from '@/components/product/SizeChartModal';
import ProductAccordion from '@/components/product/ProductAccordion';
import ReviewsSection from '@/components/product/ReviewsSection';
import RelatedProducts from '@/components/product/RelatedProducts';
import ProductDetailsSkeleton from '@/components/product/ProductDetailsSkeleton';
import { formatInr } from '@/utils/currency';

const CardBody = Card.Body as React.ComponentType<
  React.PropsWithChildren<React.ComponentProps<typeof Card.Body>>
>;

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL'];
const DEFAULT_COLORS = [
  { name: 'Black', value: '#000000' },
  { name: 'Brown', value: '#7B4214' },
  { name: 'Beige', value: '#D1C9C1' },
  { name: 'Blush Peach', value: '#f7e3d4' },
];

const HEX_TO_NAME: Record<string, string> = {
  '#000000': 'Black',
  '#111111': 'Onyx Black',
  '#7b4214': 'Warm Brown',
  '#c6bdb5': 'Oatmeal',
  '#f2d8cb': 'Blush Peach',
  '#d1c9c1': 'Beige',
  '#f7e3d4': 'Soft Peach',
  '#3b9668': 'Emerald Green',
  '#9ed414': 'Lime Green',
  '#060a82': 'Deep Navy',
  '#ff7e47': 'Coral Orange',
  '#add8e6': 'Light Blue',
  '#00008b': 'Indigo Blue',
  '#3b474e': 'Slate Grey',
  '#fc9faf': 'Pastel Rose',
  '#811428': 'Burgundy',
  '#f5f5dc': 'Natural Beige',
  '#000080': 'Classic Navy',
  '#808000': 'Olive',
  '#722f37': 'Wine Red',
  '#191970': 'Midnight',
  '#50c878': 'Forest Green',
  '#d4af37': 'Rich Gold',
  '#a0522d': 'Sienna',
  '#808080': 'Heather Grey',
  '#c19a6b': 'Camel Tan',
  '#1e40af': 'Royal Blue',
  '#4b0082': 'Deep Purple',
  '#ffffff': 'Pure White',
  '#ffb6c1': 'Soft Pink',
  '#87ceeb': 'Sky Blue',
  '#ec4899': 'Blossom Pink',
  '#166534': 'Dark Olive',
  '#7c4a2d': 'Cognac Brown',
};

export default function ProductDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const theme = useTheme();
  const isLight = theme.background === '#F8F7F4';
  const ui = useStorefrontTheme();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { addToCart, cartCount } = useCart();
  const scrollRef = useRef<ScrollView>(null);
  const reviewsSectionY = useRef<number>(0);

  const [product, setProduct] = useState<BackendProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedColor, setSelectedColor] = useState(0);
  const [selectedSize, setSelectedSize] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isLiked, setIsLiked] = useState(false);

  const loadProduct = useCallback(async () => {
    if (!slug) return;
    try {
      setLoading(true);
      setError(null);
      const res = await productsApi.getBySlug(slug);
      if (res?.data) {
        setProduct(res.data);
      } else {
        setError('Product not found');
      }
    } catch (err: any) {
      console.warn('Failed to load product from API:', err);
      setError(err.message || 'Product not found');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    reviewsSectionY.current = 0;
    setSelectedColor(0);
    setSelectedSize(0);
    setQuantity(1);
    setIsLiked(false);
    setSizeChartOpen(false);
    void loadProduct();
  }, [loadProduct]);

  const variants = useMemo(() => {
    return Array.isArray(product?.variants) ? product.variants : [];
  }, [product?.variants]);

  // Extract available sizes from variants or default
  const availableSizes = useMemo(() => {
    if (variants.length > 0) {
      const extracted = variants.map((v) => {
        const parts = String(v.title ?? '').split('/');
        return parts.length > 1 ? parts[parts.length - 1].trim() : parts[0].trim();
      });
      const unique = Array.from(new Set(extracted)).filter(Boolean);
      if (unique.length > 0) return unique;
    }
    return DEFAULT_SIZES;
  }, [variants]);

  // Extract available colors from metadata or variants
  const availableColors = useMemo(() => {
    const slugKey = product?.slug || '';
    const meta = PRODUCT_METADATA_MAP[slugKey];
    if (meta?.colors && meta.colors.length > 0) {
      return meta.colors.map((hex) => {
        const lower = hex.toLowerCase();
        const name = HEX_TO_NAME[lower] || meta.subtitle || 'Color Option';
        return {
          name,
          value: hex,
        };
      });
    }

    if (variants.length > 0) {
      const colorsMap = new Map<string, string>();
      variants.forEach((v) => {
        const parts = String(v.title ?? '').split('/');
        const colorName = parts[0].trim().toLowerCase();
        const hex = COLOUR_HEX[colorName];
        if (hex) {
          const lower = hex.toLowerCase();
          const name = HEX_TO_NAME[lower] || parts[0].trim();
          colorsMap.set(hex, name);
        }
      });
      if (colorsMap.size > 0) {
        return Array.from(colorsMap.entries()).map(([value, name]) => ({
          name,
          value,
        }));
      }
    }

    return DEFAULT_COLORS;
  }, [product?.slug, variants]);

  // Determine current active variant based on selected size / color
  const selectedVariant = useMemo<ProductVariant | null>(() => {
    if (variants.length === 0) return null;

    const sizeName = availableSizes[selectedSize] || 'M';
    const wantedSize = sizeName.toLowerCase();

    // Match variant by size
    const match = variants.find((v) => {
      const parts = String(v.title ?? '').split('/');
      const s = parts[parts.length - 1].trim().toLowerCase();
      return s === wantedSize;
    });

    if (match) return match;

    // Fallback: cheapest in-stock variant
    const inStockList = variants.filter((v) => v.stock > 0);
    return inStockList.length > 0 ? inStockList[0] : variants[0];
  }, [variants, availableSizes, selectedSize]);

  // Determine price & compare price
  const displayPrice = useMemo(() => {
    if (selectedVariant?.price) {
      return formatInr(selectedVariant.price);
    }
    const raw = product?.priceFrom || product?.price || '85.00';
    return formatInr(raw);
  }, [selectedVariant, product]);

  const displayComparePrice = useMemo(() => {
    const raw = selectedVariant?.compareAtPrice || product?.compareAtPrice;
    if (raw) {
      return formatInr(raw);
    }
    return null;
  }, [selectedVariant, product]);

  const discountPercent = useMemo(() => {
    if (!displayComparePrice || !displayPrice) return null;
    const numCurrent = parseFloat(displayPrice.replace(/[^0-9.]/g, ''));
    const numOld = parseFloat(displayComparePrice.replace(/[^0-9.]/g, ''));
    if (numOld > numCurrent && numCurrent > 0) {
      const pct = Math.round(((numOld - numCurrent) / numOld) * 100);
      return pct > 0 ? `${pct}% OFF` : null;
    }
    return null;
  }, [displayPrice, displayComparePrice]);

  const stockStatus = useMemo(() => {
    const stock = selectedVariant?.stock;
    if (typeof stock === 'number') {
      if (stock <= 0) return { label: 'Out of stock', type: 'out' };
      if (stock <= 5) return { label: `Only ${stock} left`, type: 'low' };
      return { label: 'In stock', type: 'in' };
    }
    if (product?.inStock === false) {
      return { label: 'Out of stock', type: 'out' };
    }
    return { label: 'In stock', type: 'in' };
  }, [selectedVariant, product]);

  const stockLimit = useMemo(() => {
    if (typeof selectedVariant?.stock === 'number' && selectedVariant.stock > 0) {
      return Math.min(10, selectedVariant.stock);
    }
    return 10;
  }, [selectedVariant]);

  // Extract gallery images
  const galleryImages = useMemo(() => {
    const list: string[] = [];
    if (Array.isArray(product?.images) && product.images.length > 0) {
      product.images.forEach((img) => {
        const u = typeof img === 'string' ? img : img?.url;
        if (u) list.push(u);
      });
    }
    if (list.length === 0 && product?.image) {
      list.push(product.image);
    }
    return list;
  }, [product]);

  const requireSignInForCart = () => {
    if (isAuthLoading) {
      Toast.info('Please wait while we check your sign-in status', 1.5);
      return false;
    }
    if (!isAuthenticated) {
      Toast.info('Please sign in to add products to your bag', 1.5);
      router.push('/login');
      return false;
    }
    return true;
  };

  const handleToggleWishlist = async () => {
    if (!isAuthenticated) {
      Toast.info('Please log in to add items to your wishlist', 2);
      router.push('/login');
      return;
    }
    if (!product?.id) return;
    try {
      const res = await wishlistApi.toggle(product.id);
      setIsLiked(res.action === 'added');
      Toast.success(res.action === 'added' ? 'Added to wishlist' : 'Removed from wishlist', 1.5);
    } catch (e: any) {
      console.warn('Wishlist toggle error:', e);
      Toast.fail('Could not update wishlist', 1.5);
    }
  };

  const handleAddToCart = async () => {
    if (!requireSignInForCart()) return;
    if (!selectedVariant?.id) {
      Toast.fail('No available variant selected', 1.5);
      return;
    }
    if (stockStatus.type === 'out') {
      Toast.fail('This item is currently out of stock', 1.5);
      return;
    }
    try {
      setIsAdding(true);
      const res = await addToCart(selectedVariant.id, quantity);
      if (res.success) {
        Toast.success('Added to your bag!', 1.5);
      } else {
        Toast.fail(res.error || 'Could not add to bag', 2);
      }
    } catch (err: any) {
      Toast.fail('Error adding to bag', 1.5);
    } finally {
      setIsAdding(false);
    }
  };

  const categoryName =
    typeof product?.category === 'object' && product?.category?.name
      ? product.category.name
      : typeof product?.category === 'string'
      ? product.category
      : 'General';

  const ratingVal =
    typeof product?.rating === 'object' && product?.rating?.average
      ? product.rating.average.toFixed(1)
      : '–';

  const reviewsCount =
    typeof product?.rating === 'object' && typeof product?.rating?.count === 'number'
      ? product.rating.count
      : (product?.reviews?.length ?? 0);

  const meta = product?.slug ? PRODUCT_METADATA_MAP[product.slug] : null;
  const badgeTag = meta?.badge ?? (product?.isFeatured ? 'New in' : null);

  const showSizes =
    categoryName !== 'Beauty' &&
    categoryName !== 'Fragrance' &&
    availableSizes.length > 0 &&
    !(availableSizes.length === 1 && (availableSizes[0] === 'One Size' || availableSizes[0].includes('100ml')));

  const scrollToReviews = () => {
    if (reviewsSectionY.current > 0) {
      scrollRef.current?.scrollTo({ y: Math.max(0, reviewsSectionY.current - 16), animated: true });
    }
  };

  const isSoldOut = stockStatus.type === 'out';
  const statusColor = stockStatus.type === 'in'
    ? (isLight ? '#226746' : '#8BD8AB')
    : isSoldOut ? (isLight ? '#A43E42' : '#FFA7AB') : (isLight ? '#8A5715' : '#F4C077');
  const specs = [
    { label: 'Brand', value: product?.brand || 'Eco Studio' },
    { label: 'Category', value: categoryName },
    { label: 'SKU', value: selectedVariant?.sku || product?.slug?.toUpperCase() || 'ECO-ITEM' },
  ];

  return (
    <ThemeProvider value={ui}>
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: ui.fill_base }]}>
        <StatusBar style={isLight ? 'dark' : 'light'} />
        <View style={[styles.header, { borderBottomColor: ui.border_color_base }]}>
          <View style={styles.headerInner}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Go back"
              activeOpacity={0.7}
              style={styles.backButton}
              onPress={() => router.canGoBack() ? router.back() : router.replace('/shop')}
            >
              <Ionicons name="arrow-back" size={21} color={ui.color_text_base} />
              <Text style={[styles.backLabel, { color: ui.color_text_base }]}>Back</Text>
            </TouchableOpacity>
            <View style={styles.headerActions}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={isLiked ? 'Remove from wishlist' : 'Save to wishlist'}
                accessibilityState={{ selected: isLiked, disabled: !product || loading }}
                disabled={!product || loading}
                onPress={handleToggleWishlist}
                activeOpacity={0.7}
                style={styles.iconButton}
              >
                <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={22}
                  color={isLiked ? '#C53543' : ui.color_text_base} />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Open bag, ${cartCount} items`}
                onPress={() => router.push('/bag')}
                activeOpacity={0.7}
                style={styles.iconButton}
              >
                <View style={styles.bagIconWrap}>
                  <Ionicons name="bag-handle-outline" size={22} color={ui.color_text_base} />
                  {cartCount > 0 && (
                    <View
                      style={[styles.bagCountBadge, { backgroundColor: ui.brand_primary, borderColor: ui.fill_base }]}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    >
                      <Text style={[styles.bagCountText, { color: ui.color_text_base_inverse }]}>
                        {cartCount > 99 ? '99+' : cartCount}
                      </Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.page}
        >
          {loading ? (
            <ProductDetailsSkeleton />
          ) : error || !product ? (
            <View style={styles.error}>
              <Ionicons name="cube-outline" size={36} color={ui.color_text_caption} />
              <Text accessibilityRole="header" style={[styles.sectionHeading, { color: ui.color_text_base }]}>
                Product unavailable
              </Text>
              <Text style={[styles.errorCopy, { color: ui.color_text_caption }]}>
                We couldn’t load this product. Try again or return to the shop.
              </Text>
              <Button type="primary" onPress={loadProduct} style={styles.errorButton}>Try again</Button>
              <Button type="ghost" onPress={() => router.replace('/shop')} style={styles.errorButton}>
                Back to shop
              </Button>
            </View>
          ) : (
            <>
              <ProductGallery
                key={product.id || product.slug}
                images={galleryImages}
                productName={product.name}
                tag={badgeTag}
              />

              <View style={styles.summary}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Browse Shop"
                  onPress={() => router.push('/shop')}
                  activeOpacity={0.7}
                  style={styles.category}
                >
                  <Text style={[styles.categoryLabel, { color: ui.color_text_caption }]}>{categoryName}</Text>
                  <Ionicons name="chevron-forward" size={12} color={ui.color_text_caption} />
                </TouchableOpacity>
                <Text accessibilityRole="header" style={[styles.title, { color: ui.color_text_base }]}>
                  {product.name}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={scrollToReviews}
                  activeOpacity={0.72}
                  style={styles.ratingLink}
                >
                  {reviewsCount > 0 && (
                    <>
                      <Ionicons name="star" size={14} color={isLight ? '#9E650D' : '#F4C077'} />
                      <Text style={[styles.rating, { color: ui.color_text_base }]}>{ratingVal}</Text>
                    </>
                  )}
                  <Text style={[styles.reviewLabel, { color: ui.color_text_caption }]}>
                    {reviewsCount > 0 ? `${reviewsCount} ${reviewsCount === 1 ? 'review' : 'reviews'}` : 'Reviews'}
                  </Text>
                  <Ionicons name="chevron-down" size={12} color={ui.color_text_caption} />
                </TouchableOpacity>
                <View style={styles.priceRow}>
                  <View style={styles.priceGroup}>
                    <Text style={[styles.price, { color: ui.color_text_base }]}>{displayPrice}</Text>
                    {discountPercent && (
                      <>
                        <Text style={[styles.comparePrice, { color: ui.color_text_caption }]}>{displayComparePrice}</Text>
                        <Text style={[styles.discount, { color: ui.color_text_base, backgroundColor: ui.fill_tap }]}>
                          {discountPercent}
                        </Text>
                      </>
                    )}
                  </View>
                  <View style={styles.availability} accessibilityLiveRegion="polite">
                    <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                    <Text style={[styles.statusLabel, { color: statusColor }]}>{stockStatus.label}</Text>
                  </View>
                </View>
              </View>

              <Card style={{ borderRadius: ui.radius_md, paddingBottom: 0 }}>
                <CardBody style={styles.options}>
                  {availableColors.length > 0 && (
                    <View style={styles.option}>
                      <Text style={[styles.optionLabel, { color: ui.color_text_base }]}>
                        Colour <Text style={{ color: ui.color_text_caption, fontWeight: '400' }}>
                          {availableColors[selectedColor]?.name}
                        </Text>
                      </Text>
                      <View style={styles.optionChoices}>
                        {availableColors.map((color, index) => (
                          <TouchableOpacity
                            key={color.value}
                            accessibilityRole="button"
                            accessibilityLabel={`Colour ${color.name}`}
                            accessibilityState={{ selected: selectedColor === index }}
                            activeOpacity={0.75}
                            onPress={() => setSelectedColor(index)}
                            style={[styles.swatch, {
                              borderColor: selectedColor === index ? ui.brand_primary : ui.border_color_base,
                            }]}
                          >
                            <View style={[styles.swatchColor, { backgroundColor: color.value, borderColor: ui.border_color_base }]} />
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  {showSizes && (
                    <View style={styles.option}>
                      <View style={styles.optionHeader}>
                        <Text style={[styles.optionLabel, { color: ui.color_text_base }]}>Size</Text>
                        <TouchableOpacity accessibilityRole="button" onPress={() => setSizeChartOpen(true)}
                          activeOpacity={0.75} style={styles.sizeGuide}>
                          <Text style={[styles.reviewLabel, { color: ui.color_text_caption }]}>Size guide</Text>
                        </TouchableOpacity>
                      </View>
                      <View style={styles.optionChoices}>
                        {availableSizes.map((size, index) => {
                          const selected = index === selectedSize;
                          return (
                            <Button
                              key={size}
                              size="small"
                              type={selected ? 'primary' : 'ghost'}
                              style={styles.sizeButton}
                              styles={{
                                underlayStyle: { width: 'auto' },
                                smallUnderlayContainerRaw: { paddingLeft: 16, paddingRight: 16 },
                              }}
                              accessibilityLabel={`Size ${size}`}
                              accessibilityState={{ selected }}
                              onPress={() => {
                                setSelectedSize(index);
                                setQuantity(1);
                              }}
                            >
                              {size}
                            </Button>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  <View style={[styles.quantityRow, { borderTopColor: ui.border_color_base }]}>
                    <Text style={[styles.optionLabel, { color: ui.color_text_base }]}>Quantity</Text>
                    <View style={[styles.stepper, { borderColor: ui.border_color_base }]}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Decrease quantity"
                        disabled={quantity <= 1 || isSoldOut}
                        onPress={() => setQuantity((value) => Math.max(1, value - 1))}
                        style={styles.iconButton}
                      >
                        <Ionicons name="remove" size={18} color={ui.color_text_base}
                          style={{ opacity: quantity <= 1 || isSoldOut ? 0.35 : 1 }} />
                      </TouchableOpacity>
                      <Text accessibilityLiveRegion="polite" style={[styles.quantity, { color: ui.color_text_base }]}>
                        {quantity}
                      </Text>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Increase quantity"
                        disabled={quantity >= stockLimit || isSoldOut}
                        onPress={() => setQuantity((value) => Math.min(stockLimit, value + 1))}
                        style={styles.iconButton}
                      >
                        <Ionicons name="add" size={18} color={ui.color_text_base}
                          style={{ opacity: quantity >= stockLimit || isSoldOut ? 0.35 : 1 }} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </CardBody>
              </Card>

              <View style={styles.detailSection}>
                <Text accessibilityRole="header" style={[styles.sectionHeading, { color: ui.color_text_base }]}>
                  Product details
                </Text>
                {!!product.description && (
                  <Text style={[styles.description, { color: ui.color_text_caption }]}>{product.description}</Text>
                )}
                <Card style={{ borderRadius: ui.radius_md, paddingBottom: 0 }}>
                  <CardBody style={styles.specs}>
                    {specs.map(({ label, value }, index) => (
                      <View key={label} style={[styles.specRow, index > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: ui.border_color_base,
                      }]}>
                        <Text style={[styles.specLabel, { color: ui.color_text_caption }]}>{label}</Text>
                        <Text style={[styles.specValue, { color: ui.color_text_base }]}>{value}</Text>
                      </View>
                    ))}
                  </CardBody>
                </Card>
                <ProductAccordion category={categoryName} />
                <PolicyCards />
              </View>

              <View onLayout={({ nativeEvent }) => { reviewsSectionY.current = nativeEvent.layout.y; }}>
                <ReviewsSection key={product.id || product.slug} productId={product.id || product.slug} />
              </View>
              <RelatedProducts currentProductId={product.id} currentProductSlug={product.slug} />
            </>
          )}
        </ScrollView>

        {product && !loading && !error && (
          <View style={[styles.purchaseBar, { borderTopColor: ui.border_color_base }]}>
            <View style={styles.purchaseInner}>
              <View style={styles.purchaseAmount}>
                <Text style={[styles.purchasePrice, { color: ui.color_text_base }]}>{displayPrice}</Text>
                {quantity > 1 && (
                  <Text style={[styles.purchaseUnit, { color: ui.color_text_caption }]}>per item</Text>
                )}
              </View>
              <View style={styles.purchaseButtonWrap}>
                <Button
                  type="primary"
                  loading={isAdding}
                  disabled={isAdding || isSoldOut}
                  onPress={handleAddToCart}
                  style={styles.purchaseButton}
                  styles={{ rawText: { fontWeight: '600' } }}
                >
                  {isSoldOut ? 'Sold out' : 'Add to bag'}
                </Button>
              </View>
            </View>
          </View>
        )}
        <SizeChartModal isOpen={sizeChartOpen} onClose={() => setSizeChartOpen(false)} />
      </SafeAreaView>
    </ThemeProvider>
  );
}

const MAX_WIDTH = 640;
const GUTTER = 20;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  headerInner: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    minHeight: 56,
    paddingHorizontal: GUTTER,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  backLabel: { fontSize: 14, fontWeight: '500' },
  headerActions: { flexDirection: 'row', gap: 4, marginRight: -10 },
  iconButton: { minHeight: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  bagIconWrap: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  bagCountBadge: {
    position: 'absolute',
    top: -2,
    right: -5,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderWidth: 2,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bagCountText: { fontSize: 9, lineHeight: 12, fontWeight: '700', textAlign: 'center' },
  scroll: { flex: 1 },
  page: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: GUTTER,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 24,
  },
  summary: { gap: 4 },
  category: { minHeight: 28, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5 },
  categoryLabel: { fontSize: 12, fontWeight: '500', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.8, fontWeight: '600' },
  ratingLink: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  rating: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  reviewLabel: { fontSize: 13, textDecorationLine: 'underline' },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  priceGroup: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 },
  price: { fontSize: 24, lineHeight: 30, fontWeight: '600', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  comparePrice: { fontSize: 14, textDecorationLine: 'line-through', fontVariant: ['tabular-nums'] },
  discount: { fontSize: 11, fontWeight: '600', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  availability: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { fontSize: 12, fontWeight: '600' },
  options: { borderTopWidth: 0, padding: 16, paddingVertical: 16, gap: 16 },
  option: { gap: 8 },
  optionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  optionLabel: { fontSize: 14, lineHeight: 21, fontWeight: '600' },
  optionChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizeGuide: { minHeight: 44, justifyContent: 'center' },
  sizeButton: { minWidth: 44, borderRadius: 12 },
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, padding: 4 },
  swatchColor: { flex: 1, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  quantityRow: {
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepper: { borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center' },
  quantity: { minWidth: 24, textAlign: 'center', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  detailSection: { gap: 12 },
  sectionHeading: { fontSize: 20, lineHeight: 27, fontWeight: '600', letterSpacing: -0.5 },
  description: { fontSize: 14, lineHeight: 22 },
  specs: { borderTopWidth: 0, paddingVertical: 0, paddingHorizontal: 16 },
  specRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 13 },
  specLabel: { fontSize: 13, flexShrink: 0 },
  specValue: { fontSize: 13, fontWeight: '500', textAlign: 'right', flexShrink: 1 },
  purchaseBar: { borderTopWidth: StyleSheet.hairlineWidth },
  purchaseInner: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    paddingHorizontal: GUTTER,
    paddingVertical: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  purchaseAmount: { flexShrink: 1, maxWidth: '42%' },
  purchasePrice: { fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  purchaseUnit: { fontSize: 11, marginTop: 2 },
  purchaseButtonWrap: { flex: 1, minWidth: 116 },
  purchaseButton: { borderRadius: 12 },
  error: { minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorCopy: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  errorButton: { width: 160, borderRadius: 12 },
});
