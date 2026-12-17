import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StyleSheet,
  View,
  ScrollView,
} from 'react-native';
import { Text } from '@/components/ui/text';
import Animated, { ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, Toast } from '@ant-design/react-native';

import { useAuth } from '@/context/auth-context';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { HeartButton } from '@/components/ui/heart-button';
import { IconButton } from '@/components/ui/icon-button';
import { Reveal, RollingText, staggerDelay } from '@/components/ui/motion';
import { duration, easing, font, haptics, radius, shape, typography, useAppTheme } from '@/theme';
import { useCart } from '@/context/cart-context';
import {
  productsApi,
  ratingOf,
  swatchColor,
  type BackendProduct,
  type CardProduct,
  type ColorOption,
  type ProductVariant,
} from '@/services/products-api';
import { wishlistApi } from '@/services/wishlist-api';

import ProductGallery from '@/components/product/ProductGallery';
import { ColourSwatch } from '@/components/product/ColourSwatch';
import { galleryImageWidth, prefetchImages } from '@/utils/sized-image';
import PolicyCards from '@/components/product/PolicyCards';
import SizeChartModal from '@/components/product/SizeChartModal';
import ProductAccordion from '@/components/product/ProductAccordion';
import ReviewsSection from '@/components/product/ReviewsSection';
import RelatedProducts from '@/components/product/RelatedProducts';
import ProductDetailsSkeleton from '@/components/product/ProductDetailsSkeleton';
import { Touchable } from '@/components/ui/touchable';
import { formatInr } from '@/utils/currency';

const CardBody = Card.Body as React.ComponentType<
  React.PropsWithChildren<React.ComponentProps<typeof Card.Body>>
>;

/** The purchase bar rises from the bottom edge once the product is ready. */
const PURCHASE_BAR_ENTERING = SlideInDown.duration(duration.slow).easing(easing.enter).reduceMotion(ReduceMotion.System);
/** How long "Added to bag" stays on the button before it resets. */
const ADDED_CONFIRMATION_MS = 1600;

const buyable = (v: ProductVariant) => v.isActive !== false && v.stock > 0;

/** Colourways from the API, or from the variants for older responses. */
function colourOptions(product: BackendProduct | null, variants: ProductVariant[]): ColorOption[] {
  if (product?.options?.colors?.length) return product.options.colors;
  const seen = new Map<string, ColorOption>();
  for (const v of variants) {
    if (!v.colorName || seen.has(v.colorName)) continue;
    seen.set(v.colorName, {
      name: v.colorName, family: v.colorFamily ?? null, familyLabel: null, hex: null, image: null,
      inStock: variants.some((x) => x.colorName === v.colorName && buyable(x)),
    });
  }
  return [...seen.values()];
}

/** Garment details worth listing, in a fixed order, with readable labels. */
const ATTRIBUTE_LABELS: Record<string, string> = {
  fit: 'Fit', neckline: 'Neckline', sleeve: 'Sleeve', length: 'Length', rise: 'Rise',
  legShape: 'Leg shape', closure: 'Closure', silhouette: 'Silhouette', kurtaShape: 'Kurta shape',
  work: 'Work', setContents: 'Set contents', stitching: 'Stitching', drape: 'Drape', blousePiece: 'Blouse piece', lining: 'Lining', hood: 'Hood',
  fastening: 'Fastening', packCount: 'Items in pack',
};
const sentenceCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replace(/-/g, ' ');

const GALLERY_STYLE_KEYS: Record<string, string> = {
  'ivory-cotton-crew-neck-t-shirt': 'tee',
  'navy-cotton-pique-polo': 'polo',
  'sage-ribbed-tank-top': 'tank',
  'terracotta-boxy-crop-top': 'crop',
  'plum-tie-neck-blouse': 'blouse',
  'sky-blue-cotton-shirt': 'shirt',
  'mustard-cotton-tunic': 'tunic',
};

function galleryUrlForColour(product: BackendProduct, url: string, colour: string | null) {
  const styleKey = GALLERY_STYLE_KEYS[product.slug];
  if (!styleKey) return url;

  let galleryUrl = url.replace(
    new RegExp(`/${styleKey}-(back|side|detail)\\.jpg(?=[?#]|$)`, 'i'),
    `/${styleKey}-$1-model.jpg`,
  );
  const colourImage = product.options?.colors?.find((option) => option.name === colour)?.image;
  const colourKey = colourImage?.match(
    new RegExp(`/${styleKey}-model-([a-z0-9-]+)\\.jpg(?=[?#]|$)`, 'i'),
  )?.[1];

  if (!colourKey) return galleryUrl;

  return galleryUrl.replace(
    new RegExp(`/${styleKey}-(back|side|detail)(?:-model)?\\.jpg(?=[?#]|$)`, 'i'),
    `/${styleKey}-$1-model-${colourKey}.jpg`,
  );
}

export default function ProductDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { colors, elevation, isDark } = useAppTheme();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { addToCart, cartCount } = useCart();
  const scrollRef = useRef<ScrollView>(null);
  const reviewsSectionY = useRef<number>(0);

  const [product, setProduct] = useState<BackendProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  useEffect(() => {
    if (!justAdded) return;
    const reset = setTimeout(() => setJustAdded(false), ADDED_CONFIRMATION_MS);
    return () => clearTimeout(reset);
  }, [justAdded]);
  const [isLiked, setIsLiked] = useState(false);
  // Set while the wishlist call is out, so a second tap can't send another.
  const likePending = useRef(false);
  // Everything in the wishlist, for the hearts on the "You may also like" cards.
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  // Related-card hearts waiting on the server: further taps on them are ignored until it answers.
  const pendingSaves = useRef(new Set<string>());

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
    setSelectedColor(null);
    setSelectedSize(null);
    setQuantity(1);
    setIsLiked(false);
    setSizeChartOpen(false);
    void loadProduct();
  }, [loadProduct]);

  const variants = useMemo(() => {
    return Array.isArray(product?.variants) ? product.variants : [];
  }, [product?.variants]);

  const colourChoices = useMemo(() => colourOptions(product, variants), [product, variants]);
  const sizeGroups = useMemo(() => product?.options?.sizes ?? [], [product?.options?.sizes]);
  const hasColours = colourChoices.length > 0;
  const sizeLabels = useMemo(() => sizeGroups.flatMap((g) => g.values.map((v) => v.label)), [sizeGroups]);
  const hasSizes = sizeLabels.length > 0;

  // Open on the first colourway (and size) that can actually be bought.
  useEffect(() => {
    if (!variants.length) return;
    const first = variants.find(buyable) ?? variants[0];
    setSelectedColor((current) => current ?? first.colorName ?? null);
    setSelectedSize((current) => current ?? first.size ?? null);
  }, [variants]);

  const matches = (v: ProductVariant, colour: string | null, size: string | null) =>
    (!hasColours || v.colorName === colour) && (!hasSizes || v.size === size);

  /** Whether this size can be bought in the selected colour. */
  const sizeAvailable = (size: string) => variants.some((v) => matches(v, selectedColor, size) && buyable(v));
  const sizeExists = (size: string) => variants.some((v) => matches(v, selectedColor, size));

  const selectedVariant = useMemo<ProductVariant | null>(
    () => variants.find((v) => matches(v, selectedColor, selectedSize)) ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [variants, selectedColor, selectedSize, hasColours, hasSizes],
  );

  const chooseColour = (name: string) => {
    setSelectedColor(name);
    // Keep the size if it exists in the new colour; otherwise take its first buyable size.
    if (hasSizes && !variants.some((v) => v.colorName === name && v.size === selectedSize)) {
      const next = variants.find((v) => v.colorName === name && buyable(v)) ?? variants.find((v) => v.colorName === name);
      setSelectedSize(next?.size ?? null);
    }
    setQuantity(1);
  };

  // Determine price & compare price
  const displayPrice = useMemo(() => {
    if (selectedVariant?.price) {
      return formatInr(selectedVariant.price);
    }
    const raw = product?.priceFrom || product?.price || '0';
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
    if (variants.length > 0 && !selectedVariant) return { label: 'Not available in this combination', type: 'out' };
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
  }, [selectedVariant, product, variants.length]);

  const stockLimit = useMemo(() => {
    if (typeof selectedVariant?.stock === 'number' && selectedVariant.stock > 0) {
      return Math.min(10, selectedVariant.stock);
    }
    return 10;
  }, [selectedVariant]);

  // Extract gallery images
  const galleryImages = useMemo(() => {
    if (!product) return [];

    const items = (product.images ?? [])
      .map((image) => typeof image === 'string' ? { url: image, colorName: null } : image)
      .filter((image) => Boolean(image.url));
    const selectedColourImages = selectedColor
      ? items.filter((image) => image.colorName === selectedColor).map((image) => image.url)
      : [];
    const selectedFront = product.options?.colors?.find((option) => option.name === selectedColor)?.image
      ?? (!selectedColor ? product.image : null);
    const sharedViews = items.filter((image) => !image.colorName).map((image) => image.url);
    const ordered = [
      ...selectedColourImages,
      ...(selectedFront ? [selectedFront] : []),
      ...sharedViews,
      ...(selectedColourImages.length ? [] : [product.image ?? '']),
    ];

    return [...new Set(ordered.filter(Boolean).map((url) => galleryUrlForColour(product, url, selectedColor)))].slice(0, 4);
  }, [product, selectedColor]);

  // Download every colour's first photo in the background, so picking a colour
  // cross-fades straight to a photo that is already on the phone.
  useEffect(() => {
    if (!product) return;
    const items = (product.images ?? []).map((image) => typeof image === 'string' ? { url: image, colorName: null } : image);
    const firstPhotos = (product.options?.colors ?? []).map((option) => {
      const url = items.find((image) => image.colorName === option.name)?.url ?? option.image;
      return url ? galleryUrlForColour(product, url, option.name) : null;
    });
    prefetchImages(firstPhotos, galleryImageWidth());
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

  // The heart shows whether this product is already saved, read again whenever the page comes back
  // into view (it may have been removed in the Wishlist tab). Before, it always opened empty, so a
  // tap on a saved product removed it.
  const productId = product?.id;
  const syncLiked = useCallback(async () => {
    if (!isAuthenticated || !productId) {
      setIsLiked(false);
      if (!isAuthenticated) setSavedIds({});
      return;
    }
    try {
      const res = await wishlistApi.list();
      const saved: Record<string, boolean> = {};
      for (const entry of res.data ?? []) saved[entry.productId] = true;
      setSavedIds(saved);
      setIsLiked(!!saved[productId]);
    } catch {
      // Keep what's showing.
    }
  }, [isAuthenticated, productId]);

  useFocusEffect(
    useCallback(() => {
      if (!isAuthLoading) void syncLiked();
    }, [isAuthLoading, syncLiked]),
  );

  const handleToggleWishlist = async () => {
    if (isAuthLoading || likePending.current) return;
    if (!isAuthenticated) {
      Toast.info('Please log in to add items to your wishlist', 2);
      router.push('/login');
      return;
    }
    if (!product?.id) return;
    const wasLiked = isLiked;
    likePending.current = true;
    // The heart answers at once and goes back if the server says no.
    setIsLiked(!wasLiked);
    try {
      const res = await wishlistApi.toggle(product.id);
      const added = res.action === 'added';
      setIsLiked(added);
      if (added) haptics.success();
      Toast.success(added ? 'Added to wishlist' : 'Removed from wishlist', 1.5);
    } catch (e: any) {
      console.warn('Wishlist toggle error:', e);
      setIsLiked(wasLiked);
      haptics.error();
      Toast.fail('Could not update wishlist', 1.5);
    } finally {
      likePending.current = false;
    }
  };

  // Hearts on the "You may also like" cards work like the ones in Shop.
  const toggleRelatedSave = async (item: CardProduct) => {
    if (isAuthLoading || pendingSaves.current.has(item.id)) return;
    if (!isAuthenticated) {
      Toast.info('Please log in to add items to your wishlist', 2);
      router.push('/login');
      return;
    }
    const wasSaved = !!savedIds[item.id];
    pendingSaves.current.add(item.id);
    // The heart answers at once and goes back if the server says no.
    setSavedIds((current) => ({ ...current, [item.id]: !wasSaved }));
    try {
      const res = await wishlistApi.toggle(item.id);
      const added = res.action === 'added';
      setSavedIds((current) => ({ ...current, [item.id]: added }));
      Toast.success(added ? 'Added to wishlist' : 'Removed from wishlist', 1.5);
    } catch {
      setSavedIds((current) => ({ ...current, [item.id]: wasSaved }));
      haptics.error();
      Toast.fail('Could not update wishlist', 1.5);
    } finally {
      pendingSaves.current.delete(item.id);
    }
  };

  const handleAddToCart = async () => {
    if (!requireSignInForCart()) return;
    if (!selectedVariant?.id) {
      Toast.fail('No available variant selected', 1.5);
      return;
    }
    if (stockStatus.type === 'out') {
      haptics.warning();
      Toast.fail('This item is currently out of stock', 1.5);
      return;
    }
    try {
      setIsAdding(true);
      const res = await addToCart(selectedVariant.id, quantity);
      if (res.success) {
        haptics.success();
        setJustAdded(true);
        Toast.success('Added to your bag.', 1.5);
      } else {
        haptics.error();
        Toast.fail(res.error || 'Could not add to bag', 2);
      }
    } catch (err: any) {
      haptics.error();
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

  const { value: ratingVal, count: reviewsCount } = product ? ratingOf(product) : { value: '', count: 0 };
  const badgeTag = selectedVariant?.discountPercent ? `−${selectedVariant.discountPercent}%` : null;
  const showSizes = hasSizes && !(sizeLabels.length === 1 && /^one size$/i.test(sizeLabels[0]));
  const sizeChart = product?.sizeChart ?? null;
  const categorySlug = typeof product?.category === 'object' ? product?.category?.slug : undefined;

  const scrollToReviews = () => {
    if (reviewsSectionY.current > 0) {
      scrollRef.current?.scrollTo({ y: Math.max(0, reviewsSectionY.current - 16), animated: true });
    }
  };

  const isSoldOut = stockStatus.type === 'out';
  const statusColor = stockStatus.type === 'in'
    ? colors.status.success.text
    : isSoldOut ? colors.status.danger.text : colors.status.warning.text;
  // Only what the merchant supplied; nothing is filled in for them.
  const attributeSpecs = Object.entries(product?.attributes ?? {})
    .filter(([key, value]) => ATTRIBUTE_LABELS[key] && (typeof value === 'string' || Array.isArray(value)))
    .map(([key, value]) => ({ label: ATTRIBUTE_LABELS[key], value: sentenceCase(Array.isArray(value) ? value.join(', ') : String(value)) }));
  const specs = [
    { label: 'Brand', value: product?.brand || 'Eco' },
    { label: 'Category', value: categoryName },
    ...(product?.fabric ? [{ label: 'Fabric', value: sentenceCase(product.fabric) }] : []),
    ...(product?.fibreComposition ? [{ label: 'Composition', value: product.fibreComposition }] : []),
    ...attributeSpecs,
    ...(selectedVariant?.sku ? [{ label: 'SKU', value: selectedVariant.sku }] : []),
  ];
  const card = { borderRadius: shape.card, paddingBottom: 0, backgroundColor: colors.surface.default, borderColor: colors.border.default };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background.default }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.header, { borderBottomColor: colors.border.subtle }]}>
        <View style={styles.headerInner}>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            activeOpacity={0.7}
            style={styles.backButton}
            onPress={() => router.canGoBack() ? router.back() : router.replace('/shop')}
          >
            <Ionicons name="arrow-back" size={21} color={colors.icon.primary} />
            <Text style={[styles.backLabel, { color: colors.text.primary }]}>Back</Text>
          </Touchable>
          <View style={styles.headerActions}>
            <HeartButton
              active={isLiked}
              onToggle={() => void handleToggleWishlist()}
              accessibilityLabel={isLiked ? 'Remove from wishlist' : 'Save to wishlist'}
              variant="plain"
              size="lg"
            />
            <IconButton
              icon="bag-handle-outline"
              accessibilityLabel={`Open bag, ${cartCount} items`}
              size="lg"
              badge={cartCount}
              onPress={() => router.push('/bag')}
            />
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
            <Ionicons name="cube-outline" size={36} color={colors.icon.tertiary} />
            <Text accessibilityRole="header" style={[styles.sectionHeading, { color: colors.text.primary }]}>
              Product unavailable
            </Text>
            <Text style={[styles.errorCopy, { color: colors.text.secondary }]}>
              We couldn’t load this product. Try again or return to the shop.
            </Text>
            <Button title="Try again" onPress={loadProduct} style={styles.errorButton} />
            <Button title="Back to shop" variant="outline" onPress={() => router.replace('/shop')} style={styles.errorButton} />
          </View>
        ) : (
          <>
            <ProductGallery
              key={product.id || product.slug}
              images={galleryImages}
              productName={product.name}
              tag={badgeTag}
            />

            <Reveal delay={staggerDelay(1)} style={styles.summary}>
              <Touchable
                accessibilityRole="button"
                accessibilityLabel={`Browse ${categoryName}`}
                onPress={() => router.push(categorySlug ? { pathname: '/shop', params: { category: categorySlug } } : '/shop')}
                activeOpacity={0.7}
                style={styles.category}
              >
                <Text style={[styles.categoryLabel, { color: colors.text.secondary }]}>{categoryName}</Text>
                <Ionicons name="chevron-forward" size={12} color={colors.icon.secondary} />
              </Touchable>
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[styles.title, { color: colors.text.primary }]}>
                {product.name}
              </Text>
              <Touchable
                accessibilityRole="button"
                onPress={scrollToReviews}
                activeOpacity={0.72}
                style={styles.ratingLink}
              >
                {reviewsCount > 0 && (
                  <>
                    <Ionicons name="star" size={14} color={colors.commerce.rating} />
                    <Text style={[styles.rating, { color: colors.text.primary }]}>{ratingVal}</Text>
                  </>
                )}
                <Text style={[styles.reviewLabel, { color: colors.text.secondary }]}>
                  {reviewsCount > 0 ? `${reviewsCount} ${reviewsCount === 1 ? 'review' : 'reviews'}` : 'Reviews'}
                </Text>
                <Ionicons name="chevron-down" size={12} color={colors.icon.secondary} />
              </Touchable>
              <View style={styles.priceRow}>
                <View style={styles.priceGroup}>
                  <RollingText style={[styles.price, { color: colors.text.primary }]}>{displayPrice}</RollingText>
                  {discountPercent && (
                    <>
                      <Text style={[styles.comparePrice, { color: colors.text.tertiary }]}>{displayComparePrice}</Text>
                      <Text style={[styles.discount, { color: colors.commerce.salePrice, backgroundColor: colors.status.danger.surface }]}>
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
            </Reveal>

            <Reveal delay={staggerDelay(2)}>
            <Card style={card}>
              <CardBody style={styles.options}>
                {hasColours && (
                  <View style={styles.option}>
                    <View style={styles.optionTitle}>
                      <Text style={[styles.optionLabel, { color: colors.text.primary }]}>Colour </Text>
                      {/* The colour name rolls to the new one instead of snapping. */}
                      <RollingText style={[styles.optionLabel, styles.optionValue, { color: colors.text.secondary }]}>
                        {selectedColor ?? ''}
                      </RollingText>
                    </View>
                    <View style={styles.optionChoices}>
                      {colourChoices.map((colour) => (
                        <ColourSwatch
                          key={colour.name}
                          name={colour.name}
                          color={swatchColor(colour)}
                          selected={selectedColor === colour.name}
                          inStock={colour.inStock}
                          onSelect={() => chooseColour(colour.name)}
                        />
                      ))}
                    </View>
                  </View>
                )}

                {showSizes && (
                  <View style={styles.option}>
                    <View style={styles.optionHeader}>
                      <Text style={[styles.optionLabel, { color: colors.text.primary }]}>
                        {sizeGroups.length === 1 && sizeGroups[0].system !== 'ALPHA' ? sizeGroups[0].label : 'Size'}
                      </Text>
                      {sizeChart && (
                        <Touchable accessibilityRole="button" onPress={() => setSizeChartOpen(true)}
                          activeOpacity={0.75} style={styles.sizeGuide}>
                          <Text style={[styles.reviewLabel, { color: colors.text.secondary }]}>Size chart</Text>
                        </Touchable>
                      )}
                    </View>
                    <View style={styles.optionChoices}>
                      {sizeLabels.filter(sizeExists).map((size) => {
                        const available = sizeAvailable(size);
                        return (
                          <Chip
                            key={size}
                            label={available ? size : `${size} · Sold out`}
                            selected={size === selectedSize}
                            disabled={!available}
                            accessibilityLabel={`Size ${size}${available ? '' : ', sold out'}`}
                            style={styles.sizeChip}
                            onPress={() => {
                              setSelectedSize(size);
                              setQuantity(1);
                            }}
                          />
                        );
                      })}
                    </View>
                  </View>
                )}

                <View style={[styles.quantityRow, { borderTopColor: colors.border.subtle }]}>
                  <Text style={[styles.optionLabel, { color: colors.text.primary }]}>Quantity</Text>
                  <View style={[styles.stepper, { borderColor: colors.border.default }]}>
                    <IconButton
                      icon="remove"
                      accessibilityLabel="Decrease quantity"
                      size="md"
                      haptic="light"
                      disabled={quantity <= 1 || isSoldOut}
                      onPress={() => setQuantity((value) => Math.max(1, value - 1))}
                    />
                    <RollingText accessibilityLiveRegion="polite" style={[styles.quantity, { color: colors.text.primary }]}>
                      {quantity}
                    </RollingText>
                    <IconButton
                      icon="add"
                      accessibilityLabel="Increase quantity"
                      size="md"
                      haptic="light"
                      disabled={quantity >= stockLimit || isSoldOut}
                      onPress={() => setQuantity((value) => Math.min(stockLimit, value + 1))}
                    />
                  </View>
                </View>
              </CardBody>
            </Card>
            </Reveal>

            <Reveal delay={staggerDelay(3)} style={styles.detailSection}>
              <Text accessibilityRole="header" style={[styles.sectionHeading, { color: colors.text.primary }]}>
                Product details
              </Text>
              {!!product.description && (
                <Text style={[styles.description, { color: colors.text.secondary }]}>{product.description}</Text>
              )}
              <Card style={card}>
                <CardBody style={styles.specs}>
                  {specs.map(({ label, value }, index) => (
                    <View key={label} style={[styles.specRow, index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.border.subtle,
                    }]}>
                      <Text style={[styles.specLabel, { color: colors.text.secondary }]}>{label}</Text>
                      <Text style={[styles.specValue, { color: colors.text.primary }]}>{value}</Text>
                    </View>
                  ))}
                </CardBody>
              </Card>
              <ProductAccordion careInstructions={product.careInstructions} />
              <PolicyCards />
            </Reveal>

            <View onLayout={({ nativeEvent }) => { reviewsSectionY.current = nativeEvent.layout.y; }}>
              <ReviewsSection key={product.id || product.slug} productId={product.id || product.slug} />
            </View>
            <RelatedProducts
              currentProductId={product.id}
              currentProductSlug={product.slug}
              categorySlug={categorySlug}
              savedIds={savedIds}
              onToggleSave={(item) => void toggleRelatedSave(item)}
            />
          </>
        )}
      </ScrollView>

      {product && !loading && !error && (
        <Animated.View entering={PURCHASE_BAR_ENTERING} style={[styles.purchaseBar, elevation.bar, { backgroundColor: colors.surface.default, borderTopColor: colors.border.subtle }]}>
          <View style={styles.purchaseInner}>
            <View style={styles.purchaseAmount}>
              <RollingText style={[styles.purchasePrice, { color: colors.text.primary }]}>{displayPrice}</RollingText>
              {quantity > 1 && (
                <Text style={[styles.purchaseUnit, { color: colors.text.secondary }]}>per item</Text>
              )}
            </View>
            <View style={styles.purchaseButtonWrap}>
              <Button
                title={isSoldOut ? 'Sold out' : justAdded ? 'Added to bag' : 'Add to bag'}
                icon={isSoldOut ? undefined : justAdded ? 'checkmark' : 'bag-handle-outline'}
                loading={isAdding}
                disabled={isSoldOut}
                fullWidth
                onPress={handleAddToCart}
              />
            </View>
          </View>
        </Animated.View>
      )}
      {sizeChart && <SizeChartModal isOpen={sizeChartOpen} onClose={() => setSizeChartOpen(false)} chart={sizeChart} />}
    </SafeAreaView>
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
  backLabel: { ...typography.label },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -10 },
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
  categoryLabel: { ...typography.overline },
  title: { ...typography.display },
  ratingLink: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  rating: { ...typography.bodySmall, ...font('semibold') },
  reviewLabel: { ...typography.bodySmall, textDecorationLine: 'underline' },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  priceGroup: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 },
  price: { ...typography.priceLarge },
  comparePrice: { ...typography.body, textDecorationLine: 'line-through' },
  discount: { ...typography.labelSmall, ...font('semibold'), borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3, overflow: 'hidden' },
  availability: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { ...typography.labelSmall, ...font('semibold') },
  options: { borderTopWidth: 0, padding: 16, paddingVertical: 16, gap: 16 },
  option: { gap: 8 },
  optionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  optionLabel: { ...typography.label, ...font('semibold') },
  optionValue: { ...font('regular') },
  optionChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionTitle: { flexDirection: 'row', alignItems: 'center' },
  sizeGuide: { minHeight: 44, justifyContent: 'center' },
  sizeChip: { minWidth: 52, alignItems: 'center' },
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
  stepper: { borderWidth: 1, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', padding: 2 },
  quantity: { minWidth: 28, textAlign: 'center', ...typography.label, ...font('semibold') },
  detailSection: { gap: 12 },
  sectionHeading: { ...typography.titleLarge },
  description: { ...typography.body },
  specs: { borderTopWidth: 0, paddingVertical: 0, paddingHorizontal: 16 },
  specRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 13 },
  specLabel: { ...typography.bodySmall, flexShrink: 0 },
  specValue: { ...typography.bodySmall, ...font('medium'), textAlign: 'right', flexShrink: 1 },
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
  purchasePrice: { ...typography.price },
  purchaseUnit: { ...typography.caption, marginTop: 2 },
  purchaseButtonWrap: { flex: 1, minWidth: 116 },
  error: { minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorCopy: { ...typography.body, textAlign: 'center' },
  errorButton: { width: 180, alignSelf: 'center' },
});
