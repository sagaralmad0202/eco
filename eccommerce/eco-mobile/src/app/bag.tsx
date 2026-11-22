import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { ThemeProvider } from '@ant-design/react-native/lib/style';
import { StatusBar } from 'expo-status-bar';

import { Reveal as FadeIn } from '@/components/ui/motion';
import { useTheme } from '@/hooks/use-theme';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import { formatInr } from '@/utils/currency';

export default function BagScreen() {
  const router = useRouter();
  const theme = useTheme();
  const ui = useStorefrontTheme();
  const insets = useSafeAreaInsets();
  const isLight = theme.background === '#F8F7F4';
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const {
    items,
    cartCount,
    subtotal,
    shippingFee,
    tax,
    total,
    updateQuantity,
    removeItem,
    isLoading,
    refreshCart,
    error: cartError,
  } = useCart();

  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [imgLoadErrors, setImgLoadErrors] = useState<Record<string, boolean>>({});

  // Quantity updates with bounds checking & feedback
  const handleUpdateQty = useCallback(
    async (id: string, currentQty: number, delta: number, maxStock?: number) => {
      if (updatingItemId) return;
      const targetQty = currentQty + delta;

      if (targetQty < 1) {
        return; // Decrement must not reduce below minimum permitted (1)
      }

      if (maxStock !== undefined && targetQty > maxStock) {
        Toast.info(`Only ${maxStock} item${maxStock === 1 ? '' : 's'} in stock`, 1.5);
        return;
      }

      try {
        setUpdatingItemId(id);
        const res = await updateQuantity(id, targetQty);
        if (!res.success) {
          Toast.fail(res.error || 'Failed to update quantity', 2);
        }
      } catch (err: any) {
        Toast.fail(err.message || 'Network error updating cart', 2);
      } finally {
        setUpdatingItemId(null);
      }
    },
    [updateQuantity, updatingItemId]
  );

  // Professional removal confirmation and action
  const handleRemove = useCallback(
    (id: string, name: string) => {
      Alert.alert(
        'Remove Item',
        `Are you sure you want to remove ${name} from your cart?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: async () => {
              try {
                setUpdatingItemId(id);
                const res = await removeItem(id);
                if (res.success) {
                  Toast.info('Item removed from cart', 1.5);
                } else {
                  Toast.fail(res.error || 'Failed to remove item', 2);
                }
              } catch (err: any) {
                Toast.fail(err.message || 'Network error removing item', 2);
              } finally {
                setUpdatingItemId(null);
              }
            },
          },
        ]
      );
    },
    [removeItem]
  );

  // Start the actual checkout flow; validation and payment happen on that screen.
  const handleCheckout = useCallback(async () => {
    if (items.length === 0) return;

    if (!isAuthenticated) {
      Toast.info('Please sign in to proceed to checkout', 2);
      router.push('/login');
      return;
    }

    router.push('/checkout');
  }, [items.length, isAuthenticated, router]);

  if (isAuthLoading) {
    return (
      <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={theme.text} />
        </View>
      </SafeAreaView>
    );
  }

  if (!isAuthenticated) return <Redirect href="/login" />;

  return (
    <ThemeProvider value={ui}>
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <StatusBar style={isLight ? 'dark' : 'light'} />

      <View style={[styles.headerContainer, { backgroundColor: theme.backgroundElement, borderBottomColor: ui.border_color_base }]}>
        <View style={styles.pageWidth}>
        <View style={styles.headerTitleRow}>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.text }]}>Shopping bag</Text>
          <View
            style={[
              styles.itemCountBadge,
              { backgroundColor: ui.fill_tap },
            ]}
          >
            <Text style={[styles.itemCountText, { color: ui.color_text_caption }]}>
              {cartCount}
            </Text>
          </View>
        </View>
        {items.length > 0 && <Text style={[styles.headerSubtitle, { color: ui.color_text_caption }]}>Review your items before checkout</Text>}
        </View>
      </View>

      {/* Error alert banner if any */}
      {cartError && (
        <View
          style={[
            styles.errorBanner,
            {
              backgroundColor: isLight ? '#FEF2F2' : '#3F1818',
              borderColor: isLight ? '#FECACA' : '#7F1D1D',
            },
          ]}
        >
          <AntDesign name="exclamation-circle" size={14} color="#DC2626" />
          <Text style={[styles.errorBannerText, { color: isLight ? '#991B1B' : '#FCA5A5' }]}>
            {cartError}
          </Text>
          <TouchableOpacity onPress={refreshCart} style={styles.errorBannerRetry}>
            <Text style={styles.errorBannerRetryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 60 + Math.max(insets.bottom, 16) + 30 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading && !updatingItemId}
            onRefresh={refreshCart}
            tintColor={theme.text}
          />
        }
      >
        <View style={styles.pageWidth}>
        {/* Cart Items List */}
        {items.map((item, index) => {
          const product = item.product;
          const productName = product?.name || 'Product details unavailable';
          const meta = item.variant?.title || 'Variant details unavailable';
          const stock = item.variant?.stock;
          const hasStockStatus = item.variant?.inStock !== undefined || stock !== undefined;
          const inStock = item.variant?.inStock !== false && (stock === undefined || stock > 0);

          const formattedPrice = formatInr(item.lineTotal || 0);

          const imageUrl = product?.image;
          const hasImgError = imgLoadErrors[item.id];
          const isItemUpdating = updatingItemId === item.id;
          const canDecrement = item.quantity > 1;
          const canIncrement = stock === undefined || item.quantity < stock;

          return (
            <FadeIn delay={index * 40} key={item.id}>
              <View
                style={[
                  styles.cartCard,
                  {
                    backgroundColor: ui.fill_base,
                    borderColor: ui.border_color_base,
                  },
                ]}
              >
                {/* Left: Product Image */}
                <TouchableOpacity
                  style={[
                    styles.cartImgWrap,
                    { backgroundColor: ui.fill_tap },
                  ]}
                  onPress={() => {
                    if (product?.slug) {
                      router.push(`/product/${product.slug}` as any);
                    }
                  }}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`View details for ${productName}`}
                >
                  {imageUrl && !hasImgError ? (
                    <Image
                      source={{ uri: imageUrl }}
                      style={styles.cartImg}
                      onError={() => setImgLoadErrors((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : (
                    <Ionicons name="bag-handle-outline" size={24} color={ui.color_text_caption} />
                  )}
                </TouchableOpacity>

                {/* Right: Info & Actions */}
                <View style={styles.cartBody}>
                  {/* Product Title & Variant Details */}
                  <View style={styles.itemDetails}>
                    <View style={styles.itemTitleRow}>
                    <TouchableOpacity
                      style={styles.productTitleButton}
                      onPress={() => product?.slug && router.push(`/product/${product.slug}` as any)}
                      activeOpacity={0.85}
                      disabled={!product?.slug}
                    >
                      <Text style={[styles.cartItemName, { color: theme.text }]} numberOfLines={2}>
                        {productName}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityLabel={`Remove ${productName} from shopping bag`}
                      accessibilityRole="button"
                      onPress={() => handleRemove(item.id, productName)}
                      disabled={isItemUpdating}
                      style={styles.removeBtn}
                      activeOpacity={0.7}
                    >
                      {isItemUpdating ? <ActivityIndicator size="small" color={ui.color_text_caption} /> : <AntDesign name="delete" size={17} color={ui.color_text_caption} />}
                    </TouchableOpacity>
                    </View>
                    <Text
                      style={[styles.cartItemMeta, { color: theme.textSecondary }]}
                      numberOfLines={2}
                    >
                      {meta}
                    </Text>

                    {/* Show inventory only when the server supplies it. */}
                    {hasStockStatus && <View style={styles.stockBadge}>
                      <View
                        style={[
                          styles.stockDot,
                          { backgroundColor: inStock ? '#32805A' : '#C64747' },
                        ]}
                      />
                      <Text
                        style={[
                          styles.stockText,
                          { color: inStock ? '#32805A' : '#C64747' },
                        ]}
                      >
                        {inStock ? 'In Stock' : 'Out of Stock'}
                      </Text>
                    </View>
                    }
                  </View>

                  {/* Quantity Stepper & Price Row */}
                  <View style={styles.stepperAndPriceRow}>
                    {/* Stepper container */}
                    <View
                      style={[
                        styles.stepper,
                        { backgroundColor: ui.fill_tap },
                      ]}
                    >
                      <TouchableOpacity
                        accessibilityLabel={`Decrease ${productName} quantity`}
                        accessibilityRole="button"
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        onPress={() => handleUpdateQty(item.id, item.quantity, -1, stock)}
                        disabled={!canDecrement || isItemUpdating}
                        style={[
                          styles.stepperBtn,
                          { opacity: !canDecrement || isItemUpdating ? 0.35 : 1 },
                        ]}
                      >
                        <AntDesign name="minus" size={12} color={theme.text} />
                      </TouchableOpacity>

                      <View style={styles.stepperValWrap}>
                        {isItemUpdating ? (
                          <ActivityIndicator size="small" color={theme.text} />
                        ) : (
                          <Text style={[styles.stepperVal, { color: theme.text }]}>
                            {item.quantity}
                          </Text>
                        )}
                      </View>

                      <TouchableOpacity
                        accessibilityLabel={`Increase ${productName} quantity`}
                        accessibilityRole="button"
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        onPress={() => handleUpdateQty(item.id, item.quantity, 1, stock)}
                        disabled={!canIncrement || isItemUpdating}
                        style={[
                          styles.stepperBtn,
                          { opacity: !canIncrement || isItemUpdating ? 0.35 : 1 },
                        ]}
                      >
                        <AntDesign name="plus" size={12} color={theme.text} />
                      </TouchableOpacity>
                    </View>

                    {/* Item Price */}
                    <Text style={[styles.cartItemPrice, { color: theme.text }]}>
                      {formattedPrice}
                    </Text>
                  </View>

                </View>
              </View>
            </FadeIn>
          );
        })}

        {/* Empty State */}
        {items.length === 0 && !isLoading && (
          <FadeIn delay={100}>
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: ui.fill_base,
                  borderColor: ui.border_color_base,
                },
              ]}
            >
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: ui.fill_tap },
                ]}
              >
                <Ionicons
                  name="bag-handle-outline"
                  size={40}
                  color={ui.color_text_caption}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                Your shopping bag is empty
              </Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                Explore our curated collection to discover sustainable, timeless pieces.
              </Text>
              <TouchableOpacity
                style={[styles.exploreBtn, { backgroundColor: theme.text }]}
                onPress={() => router.push('/shop')}
                activeOpacity={0.88}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.exploreBtnText, { color: theme.backgroundElement }]}
                >
                  Explore Collection
                </Text>
                <AntDesign name="arrow-right" size={15} color={theme.backgroundElement} />
              </TouchableOpacity>
            </View>
          </FadeIn>
        )}

        {/* Order Summary & Checkout Section */}
        {items.length > 0 && (
          <FadeIn delay={200}>
            <View style={styles.summarySection}>
              <Text style={[styles.summaryTitle, { color: theme.text }]}>
                Order Summary
              </Text>

              {/* Order Summary Card Container */}
              <View
                style={[
                  styles.summaryBox,
                  {
                  backgroundColor: ui.fill_base,
                  borderColor: ui.border_color_base,
                  },
                ]}
              >
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                    Subtotal
                  </Text>
                  <Text style={[styles.summaryValue, { color: theme.text }]}>
                    {formatInr(subtotal || '0')}
                  </Text>
                </View>

                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                    Shipping estimate
                  </Text>
                  <Text style={[styles.summaryValue, { color: theme.text }]}>
                    {formatInr(shippingFee || '5')}
                  </Text>
                </View>

                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                    Tax estimate
                  </Text>
                  <Text style={[styles.summaryValue, { color: theme.text }]}>
                    {formatInr(tax || '0')}
                  </Text>
                </View>

                <View
                  style={[
                    styles.summaryDivider,
                    { backgroundColor: ui.border_color_base },
                  ]}
                />

                <View style={styles.summaryTotalRow}>
                  <Text style={[styles.summaryTotalLabel, { color: theme.text }]}>
                    Order Total
                  </Text>
                  <Text style={[styles.summaryTotalValue, { color: theme.text }]}>
                    {formatInr(total || '0')}
                  </Text>
                </View>
              </View>

              {/* Checkout Button */}
              <TouchableOpacity
                accessibilityLabel="Proceed to checkout"
                accessibilityRole="button"
                onPress={handleCheckout}
                disabled={items.length === 0}
                activeOpacity={0.88}
                style={[
                  styles.checkoutBtn,
                  {
                    backgroundColor: theme.text,
                    opacity: items.length === 0 ? 0.5 : 1,
                  },
                ]}
              >
                <>
                  <Text
                    style={[
                      styles.checkoutBtnText,
                      { color: theme.backgroundElement },
                    ]}
                  >
                    Checkout
                  </Text>
                  <AntDesign
                    name="arrow-right"
                    size={16}
                    color={theme.backgroundElement}
                  />
                </>
              </TouchableOpacity>

            </View>
          </FadeIn>
        )}
        </View>
      </ScrollView>
    </SafeAreaView>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pageWidth: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  headerContainer: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { fontSize: 26, lineHeight: 32, fontWeight: '600', letterSpacing: -0.8 },
  headerSubtitle: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  itemCountBadge: { minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemCountText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  errorBanner: { maxWidth: 680, alignSelf: 'center', width: '90%', flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 4, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, gap: 8 },
  errorBannerText: { flex: 1, fontSize: 13, fontWeight: '500' },
  errorBannerRetry: { minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  errorBannerRetryText: { fontSize: 13, fontWeight: '600', color: '#DC2626' },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16 },
  cartCard: { flexDirection: 'row', alignItems: 'stretch', padding: 12, borderRadius: 20, borderWidth: 1, marginBottom: 14 },
  cartImgWrap: { width: 76, height: 104, flexShrink: 0, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', borderRadius: 14, overflow: 'hidden' },
  cartImg: { width: '100%', height: '100%', resizeMode: 'contain' },
  cartBody: { flex: 1, minWidth: 0, marginLeft: 12, justifyContent: 'space-between' },
  itemDetails: { minWidth: 0 },
  itemTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  productTitleButton: { flex: 1, minWidth: 0, minHeight: 40, justifyContent: 'center' },
  cartItemName: { fontSize: 15, lineHeight: 20, fontWeight: '600', letterSpacing: -0.25 },
  cartItemMeta: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  stockBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 },
  stockDot: { width: 6, height: 6, borderRadius: 3 },
  stockText: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  stepperAndPriceRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', rowGap: 8, columnGap: 8, marginTop: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, height: 44, paddingHorizontal: 4 },
  stepperBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepperValWrap: { minWidth: 24, alignItems: 'center', justifyContent: 'center' },
  stepperVal: { fontSize: 14, fontWeight: '600', textAlign: 'center', fontVariant: ['tabular-nums'] },
  cartItemPrice: { fontSize: 16, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  removeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, marginTop: 0 },
  emptyCard: { borderRadius: 20, borderWidth: 1, padding: 28, alignItems: 'center', marginTop: 4 },
  emptyIconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', marginBottom: 6, textAlign: 'center' },
  emptySubtitle: { maxWidth: 320, fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 20 },
  exploreBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, minHeight: 48, borderRadius: 14 },
  exploreBtnText: { fontSize: 14, fontWeight: '600' },
  summarySection: { marginTop: 10, marginBottom: 8 },
  summaryTitle: { fontSize: 19, lineHeight: 25, fontWeight: '600', letterSpacing: -0.35, marginBottom: 12 },
  summaryBox: { borderRadius: 20, borderWidth: 1, padding: 18, marginBottom: 14 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 },
  summaryLabel: { fontSize: 14, lineHeight: 20 },
  summaryValue: { fontSize: 14, lineHeight: 20, fontWeight: '500', fontVariant: ['tabular-nums'] },
  summaryDivider: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  summaryTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 10 },
  summaryTotalLabel: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  summaryTotalValue: { fontSize: 18, lineHeight: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  checkoutBtn: { minHeight: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  checkoutBtnText: { fontSize: 15, fontWeight: '600' },
});
