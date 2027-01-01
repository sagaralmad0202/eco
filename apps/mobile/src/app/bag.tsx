import React, { useState, useCallback } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { StatusBar } from 'expo-status-bar';

import { Reveal as FadeIn } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Touchable } from '@/components/ui/touchable';
import { KitBagItem, KitBlackBar } from '@/components/home/editorial/kit-bag';
import { KitIcon } from '@/components/home/editorial/kit-icon';
import { headingFace, MAX_CONTENT_WIDTH, useEditorialLayout } from '@/components/home/editorial/primitives';
import { haptics, useAppTheme } from '@/theme';
import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import { formatInr } from '@/utils/currency';
import { TAX_NOTE } from '@/constants/store-policy';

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
  const page = colors.editorial.sheet;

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
  const empty = items.length === 0;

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
            style={[styles.close, { marginLeft: s(12) - 24, marginTop: s(22) - 24 }]}
          >
            <KitIcon name="close" size={s(24)} color={body} />
          </Touchable>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={[headingFace, { color: body, fontSize: fs(empty ? 14 : 18), lineHeight: fs(empty ? 14 : 18) * (empty ? 34 / 14 : 40 / 18), letterSpacing: empty ? 3 : 4, marginLeft: s(1), marginTop: s(20) - 24, marginBottom: s(4.88) }]}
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
            const stock = item.variant?.stock;
            const openProduct = product?.slug ? () => router.push(`/product/${product.slug}` as any) : undefined;
            const remove = () => handleRemove(item.id, productName);

            return (
              <FadeIn delay={index * 40} key={item.id} exitLeft layout>
                <View style={{ paddingHorizontal: gutter, marginBottom: s(16.67) }}>
                  {/* The kit has no bin: − on the last one, or a long press, asks before removing. */}
                  <KitBagItem
                    name={productName}
                    brand={brand}
                    variant={item.variant?.title}
                    outOfStock={item.variant?.inStock === false || (stock !== undefined && stock <= 0)}
                    image={product?.image}
                    quantity={item.quantity}
                    price={formatInr(item.lineTotal || 0)}
                    busy={updatingItemId === item.id}
                    onDecrease={() => (item.quantity > 1 ? void handleUpdateQty(item.id, item.quantity, -1, stock) : remove())}
                    decreaseLabel={item.quantity > 1 ? undefined : `Remove ${productName} from cart`}
                    onIncrease={stock === undefined || item.quantity < stock ? () => void handleUpdateQty(item.id, item.quantity, 1, stock) : undefined}
                    onOpen={openProduct}
                    onHold={remove}
                  />
                </View>
              </FadeIn>
            );
          })}

          {items.length === 0 && isLoading ? <CartSkeleton /> : null}

          {items.length === 0 && !isLoading ? (
            <FadeIn delay={100} style={styles.flex}>
              <View style={[styles.empty, { paddingHorizontal: gutter, paddingBottom: s(30) }]}>
                <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(16), lineHeight: fs(16) * 1.25, textAlign: 'center' }]}>
                  You have no items in your Shopping Bag.
                </Text>
              </View>
            </FadeIn>
          ) : null}
        </ScrollView>

        {!empty ? (
          <View>
            <View style={{ paddingHorizontal: gutter, paddingBottom: s(35) }}>
              <View style={{ height: 1, backgroundColor: ink, opacity: 0.2 }} />
              <View style={[styles.itemRow, { alignItems: 'center', justifyContent: 'space-between', marginTop: s(7.7) }]}>
                <Text style={[headingFace, { color: body, fontSize: fs(14), lineHeight: fs(14) * (20 / 14), letterSpacing: 2 }]}>SUB TOTAL</Text>
                <Text style={[headingFace, { color: accent, fontSize: fs(16), lineHeight: fs(16) * (34 / 16), letterSpacing: 3 }]}>{formatInr(subtotal || '0')}</Text>
              </View>
              <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(14), lineHeight: fs(14) * (24 / 14), marginTop: s(7.9), maxWidth: s(320) }]}>
                *{TAX_NOTE.toLowerCase()}. Shipping charges and discount codes are calculated at the time of accounting.
              </Text>
            </View>
            <KitBlackBar icon="bag" label="Buy now" a11y="Buy now, go to checkout" onPress={handleCheckout} />
          </View>
        ) : !isLoading ? (
          <KitBlackBar icon="bag" label="Continue shopping" onPress={() => router.push('/shop')} />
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
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorBar: { alignItems: 'center', gap: 8, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  retry: { minHeight: 36, justifyContent: 'center' },
});
