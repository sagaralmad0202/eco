import React, { useState, useCallback } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { StatusBar } from 'expo-status-bar';

import { FadeImage } from '@/components/ui/fade-image';
import { Reveal as FadeIn } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Touchable } from '@/components/ui/touchable';
import { DiamondRule, headingFace, MAX_CONTENT_WIDTH, useEditorialLayout } from '@/components/home/editorial/primitives';
import { SHIPPING_NOTE } from '@/constants/store-policy';
import { haptics, useAppTheme } from '@/theme';
import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import { formatInr } from '@/utils/currency';

/**
 * Cart in the HiFashion kit's style (Figma 969:9325): ✕, a tracked "CART" title, rows of photo
 * + brand + name + round −/+ stepper + price, then a rule, SUB TOTAL, the shipping note and a
 * black BUY NOW bar. The cart's data, quantity limits, removal and checkout are eco's own.
 */

/** First load: the cart's shape in place of a blank page. */
function CartSkeleton() {
  const { s, gutter } = useEditorialLayout();
  return (
    <Skeleton label="Loading your cart">
      {[0, 1].map((key) => (
        <View key={key} style={[styles.itemRow, { paddingHorizontal: gutter, gap: s(12), marginBottom: s(16) }]}>
          <Bone width={s(100)} height={s(133)} radius={0} />
          <View style={{ flex: 1, gap: s(10), paddingTop: s(6) }}>
            <Bone width="50%" height={14} />
            <Bone width="80%" height={12} />
            <Bone width={s(76)} height={24} round />
            <Bone width="24%" height={14} />
          </View>
        </View>
      ))}
    </Skeleton>
  );
}

export default function BagScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const {
    items,
    subtotal,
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

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const page = colors.editorial.page;

  if (isAuthLoading) {
    return (
      <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: page }]}>
        <CartSkeleton />
      </SafeAreaView>
    );
  }

  if (!isAuthenticated) return <Redirect href="/login" />;

  const ink = colors.editorial.ink;
  const body = colors.editorial.body;
  const accent = colors.editorial.price;
  const stepperSize = Math.max(24, s(24));

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.flex, styles.column]}>
        <View style={{ paddingHorizontal: gutter }}>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Close cart"
            activeOpacity={0.6}
            onPress={close}
            style={[styles.close, { marginLeft: -12, marginTop: s(4) }]}
          >
            <Ionicons name="close-outline" size={Math.max(26, s(28))} color={ink} />
          </Touchable>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={[headingFace, { color: ink, fontSize: fs(18), letterSpacing: fs(18) * 0.25, marginTop: s(2), marginBottom: s(16) }]}
          >
            CART
          </Text>
        </View>

        {cartError ? (
          <View style={[styles.itemRow, styles.errorBar, { marginHorizontal: gutter, marginBottom: s(12), borderColor: colors.status.danger.border, backgroundColor: colors.status.danger.surface }]}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.status.danger.text} />
            <Text style={[headingFace, styles.flex, { color: colors.status.danger.text, fontSize: fs(13) }]}>{cartError}</Text>
            <Touchable accessibilityRole="button" onPress={refreshCart} style={styles.retry}>
              <Text style={[headingFace, { color: colors.status.danger.text, fontSize: fs(13), textDecorationLine: 'underline' }]}>Retry</Text>
            </Touchable>
          </View>
        ) : null}

        <ScrollView
          style={styles.flex}
          contentContainerStyle={{ paddingBottom: s(16), flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={isLoading && !updatingItemId && items.length > 0} onRefresh={refreshCart} tintColor={ink} />
          }
        >
          {items.map((item, index) => {
            const product = item.product;
            const productName = product?.name || 'Product details unavailable';
            const brand = product?.brand?.trim();
            const meta = item.variant?.title;
            const stock = item.variant?.stock;
            const outOfStock = item.variant?.inStock === false || (stock !== undefined && stock <= 0);
            const imageUrl = product?.image;
            const hasImgError = imgLoadErrors[item.id];
            const busy = updatingItemId === item.id;
            const canDecrement = item.quantity > 1 && !busy;
            const canIncrement = (stock === undefined || item.quantity < stock) && !busy;
            const openProduct = () => product?.slug && router.push(`/product/${product.slug}` as any);

            return (
              <FadeIn delay={index * 40} key={item.id} exitLeft layout>
                <View style={[styles.itemRow, { paddingHorizontal: gutter, gap: s(12), marginBottom: s(16) }]}>
                  <Touchable
                    accessibilityRole="button"
                    accessibilityLabel={`View details for ${productName}`}
                    activeOpacity={0.85}
                    disabled={!product?.slug}
                    onPress={openProduct}
                    style={[styles.photo, { width: s(100), height: s(133), backgroundColor: colors.editorial.band }]}
                  >
                    {imageUrl && !hasImgError ? (
                      <FadeImage
                        source={{ uri: imageUrl }}
                        style={StyleSheet.absoluteFill}
                        displayWidth={s(100)}
                        onError={() => setImgLoadErrors((prev) => ({ ...prev, [item.id]: true }))}
                      />
                    ) : (
                      <Ionicons name="bag-handle-outline" size={24} color={colors.editorial.muted} />
                    )}
                  </Touchable>

                  <View style={[styles.flex, { paddingTop: s(6) }]}>
                    <View style={styles.itemRow}>
                      <Touchable activeOpacity={0.7} disabled={!product?.slug} onPress={openProduct} style={styles.flex}>
                        {brand ? (
                          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.15 }]}>
                            {brand.toUpperCase()}
                          </Text>
                        ) : null}
                        <Text numberOfLines={2} maxFontSizeMultiplier={1.5} style={[headingFace, { color: body, fontSize: fs(12), lineHeight: fs(12) * 1.5, marginTop: brand ? s(4) : 0 }]}>
                          {productName}
                        </Text>
                      </Touchable>
                      <Touchable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${productName} from cart`}
                        activeOpacity={0.6}
                        disabled={busy}
                        onPress={() => handleRemove(item.id, productName)}
                        style={styles.remove}
                      >
                        <Ionicons name="trash-outline" size={Math.max(17, s(17))} color={colors.editorial.muted} />
                      </Touchable>
                    </View>
                    {meta ? (
                      <Text numberOfLines={1} maxFontSizeMultiplier={1.5} style={[headingFace, { color: colors.editorial.muted, fontSize: fs(11), marginTop: s(2) }]}>
                        {meta}
                      </Text>
                    ) : null}
                    {outOfStock ? (
                      <Text maxFontSizeMultiplier={1.5} style={[headingFace, { color: colors.status.danger.text, fontSize: fs(11), marginTop: s(2) }]}>
                        Out of stock
                      </Text>
                    ) : null}

                    {/* Round −/+ with the count between, as the kit draws it. */}
                    <View style={[styles.itemRow, { marginTop: s(10), gap: s(4) }]}>
                      <Touchable
                        accessibilityRole="button"
                        accessibilityLabel={`Decrease ${productName} quantity`}
                        disabled={!canDecrement}
                        onPress={() => handleUpdateQty(item.id, item.quantity, -1, stock)}
                        style={styles.stepTouch}
                      >
                        <View style={[styles.stepCircle, { width: stepperSize, height: stepperSize, borderColor: colors.editorial.rule, opacity: canDecrement ? 1 : 0.4 }]}>
                          <Ionicons name="remove-outline" size={14} color={body} />
                        </View>
                      </Touchable>
                      <View style={[styles.qty, { minWidth: s(16) }]}>
                        {busy ? (
                          <ActivityIndicator size="small" color={ink} />
                        ) : (
                          <Text accessibilityLabel={`Quantity ${item.quantity}`} style={[headingFace, { color: ink, fontSize: fs(14) }]}>
                            {item.quantity}
                          </Text>
                        )}
                      </View>
                      <Touchable
                        accessibilityRole="button"
                        accessibilityLabel={`Increase ${productName} quantity`}
                        disabled={!canIncrement}
                        onPress={() => handleUpdateQty(item.id, item.quantity, 1, stock)}
                        style={styles.stepTouch}
                      >
                        <View style={[styles.stepCircle, { width: stepperSize, height: stepperSize, borderColor: colors.editorial.rule, opacity: canIncrement ? 1 : 0.4 }]}>
                          <Ionicons name="add-outline" size={14} color={body} />
                        </View>
                      </Touchable>
                    </View>

                    <Text style={[headingFace, { color: accent, fontSize: fs(15), marginTop: s(6) }]}>{formatInr(item.lineTotal || 0)}</Text>
                  </View>
                </View>
              </FadeIn>
            );
          })}

          {items.length === 0 && isLoading ? <CartSkeleton /> : null}

          {items.length === 0 && !isLoading ? (
            <FadeIn delay={100}>
              <View style={[styles.empty, { paddingHorizontal: gutter, paddingTop: s(48), gap: s(16) }]}>
                <Ionicons name="bag-handle-outline" size={Math.max(36, s(40))} color={colors.editorial.muted} />
                <Text style={[headingFace, { color: ink, fontSize: fs(16), letterSpacing: fs(16) * 0.1, textAlign: 'center' }]}>
                  Your cart is empty
                </Text>
                <DiamondRule color={colors.editorial.rule} />
                <Touchable
                  accessibilityRole="button"
                  activeOpacity={0.7}
                  onPress={() => router.push('/shop')}
                  style={[styles.outline, { borderColor: colors.editorial.rule, paddingHorizontal: s(32), minHeight: Math.max(44, s(48)) }]}
                >
                  <Text style={[headingFace, { color: ink, fontSize: fs(15), letterSpacing: fs(15) * 0.12 }]}>CONTINUE SHOPPING</Text>
                </Touchable>
              </View>
            </FadeIn>
          ) : null}
        </ScrollView>

        {items.length > 0 ? (
          <View>
            <View style={{ paddingHorizontal: gutter, paddingBottom: s(16) }}>
              <View style={[styles.hairline, { backgroundColor: colors.editorial.rule }]} />
              <View style={[styles.itemRow, { justifyContent: 'space-between', marginTop: s(14) }]}>
                <Text style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.15 }]}>SUB TOTAL</Text>
                <Text style={[headingFace, { color: accent, fontSize: fs(16), letterSpacing: fs(16) * 0.1 }]}>{formatInr(subtotal || '0')}</Text>
              </View>
              <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12), lineHeight: fs(12) * 1.8, marginTop: s(10) }]}>
                *{SHIPPING_NOTE}
              </Text>
            </View>
            <Touchable
              accessibilityRole="button"
              accessibilityLabel="Buy now, go to checkout"
              activeOpacity={0.85}
              onPress={handleCheckout}
              style={[styles.buy, { backgroundColor: colors.editorial.button, minHeight: Math.max(52, s(56)), gap: s(14) }]}
            >
              <Ionicons name="bag-outline" size={Math.max(20, s(22))} color={colors.editorial.onButton} />
              <Text style={[headingFace, { color: colors.editorial.onButton, fontSize: fs(16), letterSpacing: fs(16) * 0.12 }]}>BUY NOW</Text>
            </Touchable>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start' },
  photo: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: -12, marginRight: -12 },
  stepTouch: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginHorizontal: -6 },
  stepCircle: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center' },
  qty: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  hairline: { height: StyleSheet.hairlineWidth * 2 },
  empty: { alignItems: 'center' },
  outline: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  buy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  errorBar: { alignItems: 'center', gap: 8, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  retry: { minHeight: 36, justifyContent: 'center' },
});
