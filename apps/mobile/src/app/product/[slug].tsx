import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { StyleSheet, View, ScrollView, ActivityIndicator } from 'react-native';
import { Text } from '@/components/ui/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';

import { useAuth } from '@/context/auth-context';
import { Reveal, RollingText, staggerDelay } from '@/components/ui/motion';
import { haptics, useAppTheme } from '@/theme';
import { useCart } from '@/context/cart-context';
import {
  productsApi,
  swatchColor,
  type BackendProduct,
  type CardProduct,
  type ColorOption,
  type ProductVariant,
} from '@/services/products-api';
import { wishlistApi } from '@/services/wishlist-api';

import ProductGallery from '@/components/product/ProductGallery';
import { galleryImageWidth, prefetchImages, prefetchProductImage } from '@/utils/sized-image';
import { EditorialProductCard } from '@/components/home/editorial/editorial-product-card';
import ProductDetailsSkeleton from '@/components/product/ProductDetailsSkeleton';
import { Touchable } from '@/components/ui/touchable';
import { formatInr } from '@/utils/currency';
import { RETURNS_DETAIL, RETURNS_NOTE } from '@/constants/store-policy';
import { EditorialFooter } from '@/components/home/editorial/editorial-footer';
import { DiamondRule, EcoLogo, headingFace, MAX_CONTENT_WIDTH, useEditorialLayout } from '@/components/home/editorial/primitives';

/**
 * Product page in the HiFashion kit's style (Figma 969:9389): photo with dots, tracked brand,
 * name and price, colour dots and round sizes, a black "+ ADD TO BASKET" bar with the heart,
 * MATERIALS and CARE text, the shipping / returns sections, then the rest of eco's page
 * ("You may also like") and the kit footer. No reviews, as in the kit. Variants, stock, quantity, the bag and
 * the wishlist work as before.
 */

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
  const { colors, isDark } = useAppTheme();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { addToCart, cartCount } = useCart();
  const scrollRef = useRef<ScrollView>(null);

  const [product, setProduct] = useState<BackendProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  // The kit shows the shipping row open.
  const [openPolicy, setOpenPolicy] = useState<number | null>(0);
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
    setSelectedColor(null);
    setSelectedSize(null);
    setQuantity(1);
    setIsLiked(false);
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

  const showSizes = hasSizes && !(sizeLabels.length === 1 && /^one size$/i.test(sizeLabels[0]));
  const categorySlug = typeof product?.category === 'object' ? product?.category?.slug : undefined;



  const isSoldOut = stockStatus.type === 'out';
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
  const { s, fs, gutter } = useEditorialLayout();
  const insets = useSafeAreaInsets();
  const ink = colors.editorial.ink;
  const bodyInk = colors.editorial.body;
  const muted = colors.editorial.muted;
  const sectionTitle = [headingFace, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.2, marginBottom: s(10) }];
  const paragraph = [headingFace, { color: bodyInk, fontSize: fs(13), lineHeight: fs(13) * 1.8 }];
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/shop'));
  const brand = (product?.brand || categoryName).toUpperCase();
  // The kit's CARE copy and rows (Figma 969:9389), shown as placeholder text like the footer's
  // contact lines. TODO before release: replace with eco's real care, shipping, COD and returns terms.
  const careSymbols = [
    { icon: 'triangle-outline' as const, text: 'Do not use bleach' },
    { icon: 'tumble-dryer-off' as const, text: 'Do not tumble dry' },
    { icon: 'circle-outline' as const, text: 'Dry clean with tetrachloroethylene' },
    { icon: 'iron-outline' as const, text: 'Iron at a maximum of 110ºC/230ºF' },
  ];
  const policies = [
    { icon: 'truck-outline' as const, title: 'Free Flat Rate Shipping', text: 'Estimated to be delivered on 09/11/2021 - 12/11/2021.' },
    { icon: 'tag-outline' as const, title: 'COD Policy', text: 'Payment options are shown at checkout.' },
    { icon: 'sync' as const, title: 'Return Policy', text: `${RETURNS_NOTE} ${RETURNS_DETAIL}` },
  ];
  const basketLabel = isSoldOut ? 'SOLD OUT' : justAdded ? 'ADDED TO BAG' : 'ADD TO BASKET';

  return (
    <View style={[styles.screen, { backgroundColor: colors.editorial.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* The kit header with back in place of the menu: ←, eco, bag. */}
      <View style={{ backgroundColor: colors.editorial.header, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
        <View style={[styles.headerBar, { height: Math.max(48, s(48)) }]}>
          <Touchable accessibilityRole="button" accessibilityLabel="Go back" activeOpacity={0.6} onPress={goBack} style={[styles.headerIcon, { left: s(28) - 24 }]}>
            <Ionicons name="arrow-back-outline" size={Math.max(22, s(23))} color={colors.editorial.logo} />
          </Touchable>
          <EcoLogo scale={0.76} />
          <Touchable
            accessibilityRole="button"
            accessibilityLabel={cartCount > 0 ? `Open bag, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Open bag'}
            activeOpacity={0.6}
            onPress={() => router.push(isAuthenticated ? '/bag' : '/login')}
            style={[styles.headerIcon, { right: s(35) - 24 }]}
          >
            <Ionicons name="bag-outline" size={Math.max(20, s(21))} color={colors.editorial.logo} />
            {cartCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: colors.editorial.accent }]}>
                <Text style={[headingFace, { color: '#FFFFFF', fontSize: 10 }]}>{cartCount > 99 ? '99+' : cartCount}</Text>
              </View>
            ) : null}
          </Touchable>
        </View>
      </View>

      <ScrollView ref={scrollRef} style={styles.screen} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.column}>
          {loading ? (
            <ProductDetailsSkeleton />
          ) : error || !product ? (
            <View style={[styles.error, { paddingHorizontal: gutter, gap: s(12) }]}>
              <Ionicons name="cube-outline" size={36} color={muted} />
              <Text accessibilityRole="header" style={[headingFace, { color: ink, fontSize: fs(18) }]}>Product unavailable</Text>
              <Text style={[headingFace, { color: bodyInk, fontSize: fs(13), textAlign: 'center' }]}>
                We couldn’t load this product. Try again or return to the shop.
              </Text>
              <Touchable accessibilityRole="button" onPress={loadProduct} style={[styles.outline, { borderColor: colors.editorial.rule }]}>
                <Text style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: 1.5 }]}>TRY AGAIN</Text>
              </Touchable>
              <Touchable accessibilityRole="button" onPress={() => router.replace('/shop')} style={styles.textButton}>
                <Text style={[headingFace, { color: bodyInk, fontSize: fs(13), textDecorationLine: 'underline' }]}>Back to shop</Text>
              </Touchable>
            </View>
          ) : (
            <>
              <View style={{ paddingHorizontal: gutter, paddingTop: s(12) }}>
                <ProductGallery key={product.id || product.slug} images={galleryImages} productName={product.name} dots />
              </View>

              <Reveal delay={staggerDelay(1)} style={{ paddingHorizontal: gutter, paddingTop: s(16) }}>
                <Touchable
                  accessibilityRole="button"
                  accessibilityLabel={`Browse ${categoryName}`}
                  activeOpacity={0.7}
                  onPress={() => router.push(categorySlug ? { pathname: '/shop', params: { category: categorySlug } } : '/shop')}
                  style={styles.selfStart}
                >
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink, fontSize: fs(16), letterSpacing: fs(16) * 0.25 }]}>{brand}</Text>
                </Touchable>
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={[headingFace, { color: bodyInk, fontSize: fs(16), lineHeight: fs(16) * 1.5, marginTop: s(4) }]}>
                  {product.name}
                </Text>
                <View style={[styles.row, { gap: s(10), marginTop: s(8), flexWrap: 'wrap' }]}>
                  <RollingText style={[headingFace, { color: colors.editorial.price, fontSize: fs(18) }]}>{displayPrice}</RollingText>
                </View>
              </Reveal>

              {/* Colour dots and round sizes, as the kit draws them. One item per tap on the bar. */}
              <Reveal delay={staggerDelay(2)} style={{ paddingHorizontal: gutter, paddingTop: s(14), gap: s(12) }}>
                {hasColours ? (
                  <View style={[styles.row, { gap: s(10), flexWrap: 'wrap' }]}>
                    <Text style={[headingFace, { color: muted, fontSize: fs(12), minWidth: s(44) }]}>Color</Text>
                    {colourChoices.map((colour) => {
                      const selected = selectedColor === colour.name;
                      return (
                        <Touchable
                          key={colour.name}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          accessibilityLabel={`${colour.name}${colour.inStock ? '' : ', sold out'}`}
                          activeOpacity={0.7}
                          onPress={() => chooseColour(colour.name)}
                          style={styles.swatchTouch}
                        >
                          <View style={[styles.swatchRing, { borderColor: selected ? ink : 'transparent', opacity: colour.inStock ? 1 : 0.4 }]}>
                            <View style={[styles.swatch, { backgroundColor: swatchColor(colour), borderColor: colors.editorial.rule }]} />
                          </View>
                        </Touchable>
                      );
                    })}
                  </View>
                ) : null}

                {showSizes ? (
                  <View style={[styles.row, { gap: s(8), flexWrap: 'wrap' }]}>
                    <Text style={[headingFace, { color: muted, fontSize: fs(12), minWidth: s(44) }]}>
                      {sizeGroups.length === 1 && sizeGroups[0].system !== 'ALPHA' ? sizeGroups[0].label : 'Size'}
                    </Text>
                    {sizeLabels.filter(sizeExists).map((size) => {
                      const available = sizeAvailable(size);
                      const selected = size === selectedSize;
                      return (
                        <Touchable
                          key={size}
                          accessibilityRole="button"
                          accessibilityState={{ selected, disabled: !available }}
                          accessibilityLabel={`Size ${size}${available ? '' : ', sold out'}`}
                          disabled={!available}
                          activeOpacity={0.7}
                          onPress={() => { setSelectedSize(size); setQuantity(1); }}
                          hitSlop={6}
                          style={[styles.sizeCircle, {
                            minWidth: Math.max(32, s(32)), height: Math.max(32, s(32)),
                            backgroundColor: selected ? colors.editorial.button : 'transparent',
                            borderColor: selected ? colors.editorial.button : colors.editorial.rule,
                            opacity: available ? 1 : 0.35,
                          }]}
                        >
                          <Text style={[headingFace, { color: selected ? colors.editorial.onButton : bodyInk, fontSize: fs(12), textDecorationLine: available ? 'none' : 'line-through' }]}>{size}</Text>
                        </Touchable>
                      );
                    })}
                  </View>
                ) : null}
              </Reveal>

              {/* The kit's black bar: + ADD TO BASKET on the left, the heart on the right. */}
              <View style={[styles.row, { backgroundColor: colors.editorial.button, marginTop: s(20), minHeight: Math.max(52, s(56)) }]}>
                <Touchable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isSoldOut, busy: isAdding }}
                  accessibilityLabel={isSoldOut ? 'Sold out' : `Add to bag, ${displayPrice}${quantity > 1 ? ` each, ${quantity} items` : ''}`}
                  disabled={isSoldOut || isAdding}
                  activeOpacity={0.85}
                  onPress={handleAddToCart}
                  style={[styles.row, styles.flex, { paddingHorizontal: gutter, gap: s(12), alignSelf: 'stretch' }]}
                >
                  {isAdding ? (
                    <ActivityIndicator size="small" color={colors.editorial.onButton} />
                  ) : (
                    <Ionicons name={justAdded ? 'checkmark' : 'add'} size={Math.max(20, s(22))} color={colors.editorial.onButton} />
                  )}
                  <Text style={[headingFace, { color: colors.editorial.onButton, fontSize: fs(15), letterSpacing: fs(15) * 0.12, opacity: isSoldOut ? 0.6 : 1 }]}>{basketLabel}</Text>
                </Touchable>
                <Touchable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isLiked }}
                  accessibilityLabel={isLiked ? 'Remove from wishlist' : 'Save to wishlist'}
                  activeOpacity={0.7}
                  onPress={() => void handleToggleWishlist()}
                  style={[styles.heartTouch, { marginRight: gutter - 12 }]}
                >
                  <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={Math.max(20, s(22))} color={colors.editorial.onButton} />
                </Touchable>
              </View>

              <Reveal delay={staggerDelay(3)} style={{ paddingHorizontal: gutter, paddingTop: s(28), gap: s(24) }}>
                <View>
                  <Text accessibilityRole="header" style={sectionTitle}>MATERIALS</Text>
                  {product.description ? <Text style={[paragraph, { marginBottom: s(10) }]}>{product.description}</Text> : null}
                  {specs.map(({ label, value }) => (
                    <View key={label} style={[styles.row, { gap: s(12), paddingVertical: s(3) }]}>
                      <Text style={[headingFace, { color: muted, fontSize: fs(12), width: s(96) }]}>{label}</Text>
                      <Text style={[headingFace, styles.flex, { color: bodyInk, fontSize: fs(13) }]}>{value}</Text>
                    </View>
                  ))}
                </View>

                <View>
                  <Text accessibilityRole="header" style={sectionTitle}>CARE</Text>
                  <Text style={paragraph}>
                    To keep your jackets and coats clean, you only need to freshen them up and go over them with a cloth or a clothes brush. If you need to dry clean a garment, look for a dry cleaner that uses technologies that are respectful of the environment.
                  </Text>
                  <View style={{ marginTop: s(14), gap: s(12) }}>
                    {careSymbols.map((item) => (
                      <View key={item.text} style={[styles.row, { gap: s(12) }]}>
                        <MaterialCommunityIcons name={item.icon} size={18} color={bodyInk} />
                        <Text style={[headingFace, styles.flex, { color: bodyInk, fontSize: fs(13) }]}>{item.text}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View>
                  <Text accessibilityRole="header" style={sectionTitle}>CARE</Text>
                  {policies.map((item, index) => {
                    const open = openPolicy === index;
                    return (
                      <View key={item.title} style={{ borderBottomColor: colors.editorial.rule, borderBottomWidth: StyleSheet.hairlineWidth * 2 }}>
                        <Touchable
                          accessibilityRole="button"
                          accessibilityState={{ expanded: open }}
                          activeOpacity={0.7}
                          onPress={() => setOpenPolicy(open ? null : index)}
                          style={[styles.row, { minHeight: 48, gap: s(12) }]}
                        >
                          <MaterialCommunityIcons name={item.icon} size={18} color={bodyInk} />
                          <Text style={[headingFace, styles.flex, { color: ink, fontSize: fs(14) }]}>{item.title}</Text>
                          <Ionicons name={open ? 'chevron-up-outline' : 'chevron-down-outline'} size={18} color={muted} />
                        </Touchable>
                        {open ? <Text style={[paragraph, { paddingLeft: 18 + s(12), paddingBottom: s(12), color: muted }]}>{item.text}</Text> : null}
                      </View>
                    );
                  })}
                </View>
              </Reveal>


              <View style={{ alignItems: 'center', marginTop: s(32) }}>
                <Text accessibilityRole="header" style={[headingFace, { color: ink, fontSize: fs(18), letterSpacing: fs(18) * 0.22 }]}>YOU MAY ALSO LIKE</Text>
                <DiamondRule color={colors.editorial.rule} style={{ marginTop: s(6) }} />
              </View>
              <KitRelated
                productId={product.id}
                productSlug={product.slug}
                categorySlug={categorySlug}
                savedIds={savedIds}
                onToggleSave={(item) => void toggleRelatedSave(item)}
              />
            </>
          )}
        </View>

        {!loading ? (
          <EditorialFooter
            links={[
              { label: 'Shop', onPress: () => router.push('/shop') },
              { label: 'My Orders', onPress: () => router.push(isAuthenticated ? '/orders' : '/login') },
              { label: 'Privacy', onPress: () => router.push('/privacy') },
            ]}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

/** "You may also like" as the kit draws it: a two-column grid of four, same type first. */
function KitRelated({ productId, productSlug, categorySlug, savedIds, onToggleSave }: {
  productId?: string;
  productSlug?: string;
  categorySlug?: string;
  savedIds: Record<string, boolean>;
  onToggleSave: (item: CardProduct) => void;
}) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { s, gutter, width } = useEditorialLayout();
  const [items, setItems] = useState<CardProduct[]>([]);
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const others = (list: CardProduct[]) => list.filter((p) => p.id !== productId && p.slug !== productSlug);
        const near = categorySlug ? others((await productsApi.list({ category: categorySlug, limit: 8 })).items) : [];
        const rest = near.length >= 4 ? [] : others((await productsApi.list({ sort: 'newest', limit: 8 })).items);
        if (mounted) setItems([...near, ...rest.filter((p) => !near.some((n) => n.id === p.id))].slice(0, 4));
      } catch {
        // The section simply stays hidden.
      }
    })();
    return () => { mounted = false; };
  }, [productId, productSlug, categorySlug]);
  if (!items.length) return null;
  const gap = s(12);
  const cardWidth = Math.floor((Math.min(width, MAX_CONTENT_WIDTH) - gutter * 2 - gap) / 2);
  const ratio = 200 / 165;
  return (
    <View style={[styles.row, { flexWrap: 'wrap', columnGap: gap, rowGap: s(20), paddingHorizontal: gutter, marginTop: s(20), marginBottom: s(28), alignItems: 'flex-start' }]}>
      {items.map((item) => (
        <View key={item.id}>
          <EditorialProductCard
            product={item}
            width={cardWidth}
            imageRatio={ratio}
            nameSize={12}
            onOpen={(p) => { prefetchProductImage(p.image); router.push(`/product/${p.slug || p.id}` as any); }}
          />
          <Touchable
            accessibilityRole="button"
            accessibilityState={{ selected: !!savedIds[item.id] }}
            accessibilityLabel={`${savedIds[item.id] ? 'Remove' : 'Save'} ${item.name} ${savedIds[item.id] ? 'from' : 'to'} wishlist`}
            activeOpacity={0.6}
            onPress={() => onToggleSave(item)}
            style={[styles.heartTouch, { position: 'absolute', right: 0, top: Math.round(cardWidth * ratio) - 48 }]}
          >
            <Ionicons name={savedIds[item.id] ? 'heart' : 'heart-outline'} size={18} color={colors.editorial.accent} />
          </Touchable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  selfStart: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  headerBar: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  headerIcon: { position: 'absolute', top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 6, right: 4, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  error: { alignItems: 'center', justifyContent: 'center', paddingVertical: 64 },
  outline: { borderWidth: 1, minHeight: 44, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center' },
  textButton: { minHeight: 36, justifyContent: 'center' },
  swatchTouch: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginHorizontal: -6 },
  swatchRing: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 16, height: 16, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth },
  sizeCircle: { borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  heartTouch: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
