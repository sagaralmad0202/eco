import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  View,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { StatusBar } from 'expo-status-bar';

import { Button } from '@/components/ui/button';
import { FadeImage } from '@/components/ui/fade-image';
import { Reveal as FadeIn, RollingText } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Touchable } from '@/components/ui/touchable';
import { font, haptics, radius, shape, typography, useAppTheme } from '@/theme';
import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import { formatInr } from '@/utils/currency';

/** Placeholder for the bag: two lines shaped like the real ones, then the order summary. */
function BagSkeleton() {
  const { colors } = useAppTheme();
  const surface = { backgroundColor: colors.surface.default, borderColor: colors.border.default };

  return (
    <Skeleton label="Loading your bag">
      {[0, 1].map((key) => (
        <View key={key} style={[styles.cartCard, surface]}>
          <Bone width={76} height={104} radius={shape.thumbnail} />
          <View style={styles.cartBody}>
            <View style={styles.boneStack}>
              <Bone width="74%" height={18} />
              <Bone width="46%" height={12} />
              <Bone width="28%" height={12} />
            </View>
            <View style={styles.stepperAndPriceRow}>
              <Bone width={112} height={44} round />
              <Bone width={64} height={18} />
            </View>
          </View>
        </View>
      ))}
      <View style={styles.summarySection}>
        <Bone width="42%" height={22} style={styles.summaryTitle} />
        <View style={[styles.summaryBox, surface]}>
          {[0, 1, 2].map((row) => (
            <View key={row} style={styles.summaryRow}>
              <Bone width="36%" height={14} />
              <Bone width="20%" height={14} />
            </View>
          ))}
          <View style={[styles.summaryTotalRow, styles.boneTotal]}>
            <Bone width="32%" height={18} />
            <Bone width="26%" height={22} />
          </View>
        </View>
        <Bone height={52} round />
      </View>
    </Skeleton>
  );
}

export default function BagScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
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
        haptics.warning();
        Toast.info(`Only ${maxStock} item${maxStock === 1 ? '' : 's'} in stock`, 1.5);
        return;
      }

      try {
        haptics.light();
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
      haptics.warning();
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
      <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background.canvas }]}>
        <View style={[styles.scrollContent, styles.pageWidth]}>
          <BagSkeleton />
        </View>
      </SafeAreaView>
    );
  }

  if (!isAuthenticated) return <Redirect href="/login" />;

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background.canvas }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={[styles.headerContainer, { backgroundColor: colors.surface.default, borderBottomColor: colors.border.default }]}>
        <View style={styles.pageWidth}>
        <View style={styles.headerTitleRow}>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: colors.text.primary }]}>Shopping bag</Text>
          <View
            style={[
              styles.itemCountBadge,
              { backgroundColor: colors.surface.muted },
            ]}
          >
            <Text style={[styles.itemCountText, { color: colors.text.secondary }]}>
              {cartCount}
            </Text>
          </View>
        </View>
        {items.length > 0 && <Text style={[styles.headerSubtitle, { color: colors.text.secondary }]}>Review your items before checkout</Text>}
        </View>
      </View>

      {/* Error alert banner if any */}
      {cartError && (
        <View
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.status.danger.surface,
              borderColor: colors.status.danger.border,
            },
          ]}
        >
          <AntDesign name="exclamation-circle" size={14} color={colors.status.danger.text} />
          <Text style={[styles.errorBannerText, { color: colors.status.danger.text }]}>
            {cartError}
          </Text>
          <Touchable onPress={refreshCart} style={styles.errorBannerRetry}>
            <Text style={[styles.errorBannerRetryText, { color: colors.status.danger.text }]}>Retry</Text>
          </Touchable>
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
            // The skeleton already shows a first load; the pull spinner is for refreshing a full bag.
            refreshing={isLoading && !updatingItemId && items.length > 0}
            onRefresh={refreshCart}
            tintColor={colors.text.primary}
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
            <FadeIn delay={index * 40} key={item.id} exitLeft layout>
              <View
                style={[
                  styles.cartCard,
                  {
                    backgroundColor: colors.surface.default,
                    borderColor: colors.border.default,
                  },
                ]}
              >
                {/* Left: Product Image */}
                <Touchable
                  style={[
                    styles.cartImgWrap,
                    { backgroundColor: colors.surface.muted },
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
                    <FadeImage
                      source={{ uri: imageUrl }}
                      style={styles.cartImg}
                      displayWidth={76}
                      onError={() => setImgLoadErrors((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : (
                    <Ionicons name="bag-handle-outline" size={24} color={colors.text.secondary} />
                  )}
                </Touchable>

                {/* Right: Info & Actions */}
                <View style={styles.cartBody}>
                  {/* Product Title & Variant Details */}
                  <View style={styles.itemDetails}>
                    <View style={styles.itemTitleRow}>
                    <Touchable
                      style={styles.productTitleButton}
                      onPress={() => product?.slug && router.push(`/product/${product.slug}` as any)}
                      activeOpacity={0.85}
                      disabled={!product?.slug}
                    >
                      <Text style={[styles.cartItemName, { color: colors.text.primary }]} numberOfLines={2}>
                        {productName}
                      </Text>
                    </Touchable>
                    <Touchable
                      accessibilityLabel={`Remove ${productName} from shopping bag`}
                      accessibilityRole="button"
                      onPress={() => handleRemove(item.id, productName)}
                      disabled={isItemUpdating}
                      style={styles.removeBtn}
                      activeOpacity={0.7}
                    >
                      {isItemUpdating ? <ActivityIndicator size="small" color={colors.text.secondary} /> : <AntDesign name="delete" size={17} color={colors.text.secondary} />}
                    </Touchable>
                    </View>
                    <Text
                      style={[styles.cartItemMeta, { color: colors.text.secondary }]}
                      numberOfLines={2}
                    >
                      {meta}
                    </Text>

                    {/* Show inventory only when the server supplies it. */}
                    {hasStockStatus && <View style={styles.stockBadge}>
                      <View
                        style={[
                          styles.stockDot,
                          { backgroundColor: inStock ? colors.status.success.text : colors.status.danger.text },
                        ]}
                      />
                      <Text
                        style={[
                          styles.stockText,
                          { color: inStock ? colors.status.success.text : colors.status.danger.text },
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
                        { backgroundColor: colors.surface.muted },
                      ]}
                    >
                      <Touchable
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
                        <AntDesign name="minus" size={12} color={colors.text.primary} />
                      </Touchable>

                      <View style={styles.stepperValWrap}>
                        {isItemUpdating ? (
                          <ActivityIndicator size="small" color={colors.text.primary} />
                        ) : (
                          <RollingText style={[styles.stepperVal, { color: colors.text.primary }]}>
                            {item.quantity}
                          </RollingText>
                        )}
                      </View>

                      <Touchable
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
                        <AntDesign name="plus" size={12} color={colors.text.primary} />
                      </Touchable>
                    </View>

                    {/* Item Price */}
                    <RollingText style={[styles.cartItemPrice, { color: colors.text.primary }]}>
                      {formattedPrice}
                    </RollingText>
                  </View>

                </View>
              </View>
            </FadeIn>
          );
        })}

        {/* First load: the bag's shape, not a blank page */}
        {items.length === 0 && isLoading && <BagSkeleton />}

        {/* Empty State */}
        {items.length === 0 && !isLoading && (
          <FadeIn delay={100}>
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: colors.surface.default,
                  borderColor: colors.border.default,
                },
              ]}
            >
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: colors.surface.muted },
                ]}
              >
                <Ionicons
                  name="bag-handle-outline"
                  size={40}
                  color={colors.text.secondary}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>
                Your shopping bag is empty
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.text.secondary }]}>
                Explore our curated collection to discover sustainable, timeless pieces.
              </Text>
              <Button
                title="Explore collection"
                icon="arrow-forward"
                iconPosition="trailing"
                onPress={() => router.push('/shop')}
                style={styles.exploreBtn}
              />
            </View>
          </FadeIn>
        )}

        {/* Order Summary & Checkout Section */}
        {items.length > 0 && (
          <FadeIn delay={200} layout>
            <View style={styles.summarySection}>
              <Text style={[styles.summaryTitle, { color: colors.text.primary }]}>
                Order Summary
              </Text>

              {/* Order Summary Card Container */}
              <View
                style={[
                  styles.summaryBox,
                  {
                  backgroundColor: colors.surface.default,
                  borderColor: colors.border.default,
                  },
                ]}
              >
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: colors.text.secondary }]}>
                    Subtotal
                  </Text>
                  <RollingText style={[styles.summaryValue, { color: colors.text.primary }]}>
                    {formatInr(subtotal || '0')}
                  </RollingText>
                </View>

                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: colors.text.secondary }]}>
                    Shipping estimate
                  </Text>
                  <RollingText style={[styles.summaryValue, { color: colors.text.primary }]}>
                    {formatInr(shippingFee || '5')}
                  </RollingText>
                </View>

                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: colors.text.secondary }]}>
                    Tax estimate
                  </Text>
                  <RollingText style={[styles.summaryValue, { color: colors.text.primary }]}>
                    {formatInr(tax || '0')}
                  </RollingText>
                </View>

                <View
                  style={[
                    styles.summaryDivider,
                    { backgroundColor: colors.border.default },
                  ]}
                />

                <View style={styles.summaryTotalRow}>
                  <Text style={[styles.summaryTotalLabel, { color: colors.text.primary }]}>
                    Order Total
                  </Text>
                  <RollingText style={[styles.summaryTotalValue, { color: colors.text.primary }]}>
                    {formatInr(total || '0')}
                  </RollingText>
                </View>
              </View>

              {/* Checkout Button */}
              <Button
                title="Checkout"
                accessibilityLabel="Proceed to checkout"
                icon="arrow-forward"
                iconPosition="trailing"
                fullWidth
                disabled={items.length === 0}
                onPress={handleCheckout}
              />

            </View>
          </FadeIn>
        )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  boneStack: { gap: 6 },
  boneTotal: { marginTop: 4 },
  pageWidth: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  headerContainer: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { ...typography.display },
  headerSubtitle: { ...typography.bodySmall, marginTop: 4 },
  itemCountBadge: { minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  itemCountText: { ...typography.labelSmall, ...font('semibold') },
  errorBanner: { maxWidth: 680, alignSelf: 'center', width: '90%', flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 4, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, gap: 8 },
  errorBannerText: { flex: 1, ...typography.bodySmall, ...font('medium') },
  errorBannerRetry: { minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  errorBannerRetryText: { ...typography.bodySmall, ...font('semibold') },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16 },
  cartCard: { flexDirection: 'row', alignItems: 'stretch', padding: 12, borderRadius: shape.card, borderWidth: 1, marginBottom: 14 },
  cartImgWrap: { width: 76, height: 104, flexShrink: 0, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', borderRadius: shape.thumbnail, overflow: 'hidden' },
  cartImg: { width: '100%', height: '100%', resizeMode: 'contain' },
  cartBody: { flex: 1, minWidth: 0, marginLeft: 12, justifyContent: 'space-between' },
  itemDetails: { minWidth: 0 },
  itemTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  productTitleButton: { flex: 1, minWidth: 0, minHeight: 40, justifyContent: 'center' },
  cartItemName: { ...typography.labelLarge },
  cartItemMeta: { ...typography.caption, marginTop: 2 },
  stockBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 },
  stockDot: { width: 6, height: 6, borderRadius: 3 },
  stockText: { ...typography.labelSmall },
  stepperAndPriceRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', rowGap: 8, columnGap: 8, marginTop: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.full, height: 44, paddingHorizontal: 4 },
  stepperBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepperValWrap: { minWidth: 24, alignItems: 'center', justifyContent: 'center' },
  stepperVal: { ...typography.label, ...font('semibold'), textAlign: 'center' },
  cartItemPrice: { ...typography.price },
  removeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, marginTop: 0 },
  emptyCard: { borderRadius: shape.card, borderWidth: 1, padding: 28, alignItems: 'center', marginTop: 4 },
  emptyIconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { ...typography.title, marginBottom: 6, textAlign: 'center' },
  emptySubtitle: { maxWidth: 320, ...typography.body, textAlign: 'center', marginBottom: 20 },
  exploreBtn: { alignSelf: 'center' },
  summarySection: { marginTop: 10, marginBottom: 8 },
  summaryTitle: { ...typography.title, marginBottom: 12 },
  summaryBox: { borderRadius: shape.card, borderWidth: 1, padding: 18, marginBottom: 14 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 },
  summaryLabel: { ...typography.body },
  summaryValue: { ...typography.label },
  summaryDivider: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  summaryTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 10 },
  summaryTotalLabel: { ...typography.titleSmall },
  summaryTotalValue: { ...typography.title },
});
