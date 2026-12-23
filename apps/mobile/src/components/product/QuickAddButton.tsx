import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import Reanimated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Toast } from '@ant-design/react-native';

import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';

import { CardProduct, productsApi, ProductVariant } from '@/services/products-api';
import { duration, easing, font, haptics, radius, shape, typography, useAppTheme } from '@/theme';
import { formatInr } from '@/utils/currency';

/** The tick grows out of the plus. */
const TICK_ENTERING = ZoomIn.duration(duration.normal).easing(easing.enter).reduceMotion(ReduceMotion.System);

const isAvailable = (variant: ProductVariant) =>
  variant.isActive !== false && variant.inStock !== false && variant.stock > 0;

const priceLabel = (variant: ProductVariant) => formatInr(variant.price);

/** Narrowest card footer that fits a price up to "₹9,999.00" beside the "+ Add" pill. */
export const PILL_MIN_FOOTER_WIDTH = 141;

/**
 * Whether a product card this wide should use the round "+": its footer (the card less its
 * horizontal padding and 1 pt borders) is too narrow for the price and the pill side by side.
 * True for 2-up cards on iPhone SE / mini and 360 dp Android phones.
 */
export function quickAddCompact(cardWidth: number, horizontalPadding = 12) {
  return cardWidth - (horizontalPadding + 1) * 2 < PILL_MIN_FOOTER_WIDTH;
}

/**
 * `compact`: a round "+" (✓ once added) instead of the "+ Add" pill, for product cards too narrow
 * to fit the price and the pill side by side. Same action, label and 44 pt touch target.
 */
export function QuickAddButton({ product, compact = false }: { product: CardProduct; compact?: boolean }) {
  const router = useRouter();
  const { colors, elevation } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { addToCart, isMutating } = useCart();
  const [isBusy, setIsBusy] = useState(false);
  const [isAdded, setIsAdded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const pressScale = useRef(new Animated.Value(1)).current;
  const selectedVariant = variants.find((variant) => variant.id === selectedId);
  const inStock = product.inStock !== false;
  const disabled = !inStock || isBusy || isMutating;

  useEffect(() => {
    if (!isAdded) return;
    const timer = setTimeout(() => setIsAdded(false), 2000);
    return () => clearTimeout(timer);
  }, [isAdded]);

  const setPressed = (pressed: boolean) => {
    Animated.spring(pressScale, {
      toValue: pressed ? 0.94 : 1,
      speed: 40,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  };

  // A press can end in the same render that disables the control (busy state),
  // so make sure the pill never stays stuck in its pressed-down scale.
  useEffect(() => {
    if (!isBusy) return;
    Animated.spring(pressScale, {
      toValue: 1,
      speed: 40,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  }, [isBusy, pressScale]);

  const commitVariant = async (variant: ProductVariant) => {
    if (isAuthLoading) throw new Error('Please wait while we check your sign-in status.');
    if (!isAuthenticated) {
      setIsOpen(false);
      haptics.warning();
      Toast.info('Please sign in to add products to your bag', 1.5);
      router.push('/login');
      return;
    }

    const result = await addToCart(variant.id, 1);
    if (!result.success) throw new Error(result.error || 'Could not add this item. Please try again.');
    setIsOpen(false);
    setIsAdded(true);
    haptics.success();
    Toast.show({ content: 'Added to your bag', duration: 1.5, position: 'bottom', mask: false });
  };

  const openQuickAdd = async () => {
    if (isAuthLoading) {
      Toast.info('Please wait while we check your sign-in status', 1.5);
      return;
    }
    if (!isAuthenticated) {
      haptics.warning();
      Toast.info('Please sign in to add products to your bag', 1.5);
      router.push('/login');
      return;
    }
    if (pending.current || disabled) return;
    pending.current = true;
    setIsBusy(true);
    setError(null);
    try {
      // Fallback cards do not contain variant IDs; resolve them before adding.
      const options = product.variants?.length
        ? product.variants
        : (await productsApi.getBySlug(product.slug || product.id)).data.variants || [];
      const available = options.filter(isAvailable);
      if (available.length === 0) throw new Error('This item is currently out of stock.');
      if (available.length === 1) {
        await commitVariant(available[0]);
      } else {
        setVariants(options.filter((variant) => variant.isActive !== false));
        setSelectedId(null);
        setIsOpen(true);
      }
    } catch (err) {
      haptics.error();
      Toast.show({
        content: err instanceof Error ? err.message : 'Could not load options. Please try again.',
        duration: 2,
        mask: false,
      });
    } finally {
      pending.current = false;
      setIsBusy(false);
    }
  };

  const confirmSelection = async () => {
    if (isAuthLoading) return;
    if (!isAuthenticated) {
      setIsOpen(false);
      Toast.info('Please sign in to add products to your bag', 1.5);
      router.push('/login');
      return;
    }
    if (pending.current || isMutating || !selectedVariant || !isAvailable(selectedVariant)) return;
    pending.current = true;
    setIsBusy(true);
    setError(null);
    try {
      await commitVariant(selectedVariant);
    } catch (err) {
      haptics.error();
      setError(err instanceof Error ? err.message : 'Could not add this item. Please try again.');
    } finally {
      pending.current = false;
      setIsBusy(false);
    }
  };

  const close = () => {
    if (!pending.current) setIsOpen(false);
  };

  return (
    <>
      <Animated.View style={[compact ? styles.buttonWrapCompact : styles.buttonWrap, { transform: [{ scale: pressScale }] }]}>
        <Touchable
          onPress={openQuickAdd}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          // The round button is 32 pt; its touch area still reaches 44 pt.
          hitSlop={compact ? 6 : undefined}
          disabled={disabled}
          activeOpacity={0.9}
          scaleTo={1}
          accessibilityRole="button"
          accessibilityLabel={
            !inStock
              ? `${product.name} is sold out`
              : isAdded
                ? `${product.name} added to cart`
                : `Add ${product.name} to cart`
          }
          accessibilityState={{ disabled, busy: isBusy }}
          style={[
            compact && inStock ? styles.buttonCompact : styles.button,
            elevation.sm,
            { backgroundColor: colors.action.primary, opacity: !inStock ? 0.4 : 1 },
          ]}
        >
          {isBusy ? (
            <ActivityIndicator size="small" color={colors.action.onPrimary} />
          ) : compact && inStock ? (
            <Reanimated.View key={isAdded ? 'added' : 'add'} entering={isAdded ? TICK_ENTERING : undefined}>
              <Ionicons
                name={isAdded ? 'checkmark' : 'add'}
                size={18}
                color={colors.action.onPrimary}
                accessible={false}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            </Reanimated.View>
          ) : (
            <>
              {inStock && (
                <Reanimated.View key={isAdded ? 'added' : 'add'} entering={isAdded ? TICK_ENTERING : undefined}>
                  <Ionicons
                    name={isAdded ? 'checkmark' : 'add'}
                    size={15}
                    color={colors.action.onPrimary}
                    style={styles.buttonIcon}
                    accessible={false}
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                  />
                </Reanimated.View>
              )}
              <Text style={[styles.buttonText, { color: colors.action.onPrimary }]}>
                {!inStock ? 'Sold out' : isAdded ? 'Added' : 'Add'}
              </Text>
            </>
          )}
        </Touchable>
      </Animated.View>

      <Modal visible={isOpen} transparent animationType="slide" onRequestClose={close}>
        <View style={[styles.overlay, { backgroundColor: colors.overlay.scrim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close product options" accessibilityRole="button" />
          <View
            accessibilityViewIsModal
            style={[styles.sheet, elevation.xl, { backgroundColor: colors.surface.raised, paddingBottom: Math.max(insets.bottom, 16) + 12 }]}
          >
            <View style={styles.header}>
              <View style={styles.heading}>
                <Text style={[styles.title, { color: colors.text.primary }]}>Choose an option</Text>
                <Text style={[styles.productName, { color: colors.text.secondary }]}>{product.name}</Text>
              </View>
              <Touchable onPress={close} disabled={isBusy} style={styles.close} accessibilityRole="button" accessibilityLabel="Close product options">
                <Ionicons name="close" size={22} color={colors.text.primary} />
              </Touchable>
            </View>
            <ScrollView style={styles.options} contentContainerStyle={styles.optionsContent}>
              {variants.map((variant) => {
                const available = isAvailable(variant);
                const selected = variant.id === selectedId;
                return (
                  <Touchable
                    key={variant.id}
                    disabled={!available || isBusy}
                    onPress={() => { if (!selected) haptics.selection(); setSelectedId(variant.id); setError(null); }}
                    activeOpacity={0.7}
                    accessibilityRole="radio"
                    accessibilityLabel={`${variant.title}, ${priceLabel(variant)}${available ? '' : ', sold out'}`}
                    accessibilityState={{ selected, checked: selected, disabled: !available || isBusy }}
                    style={[styles.option, { borderColor: selected ? colors.border.focus : colors.border.default, backgroundColor: selected ? colors.surface.muted : 'transparent', opacity: available ? 1 : 0.4 }]}
                  >
                    <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? colors.text.primary : colors.text.secondary} />
                    <Text style={[styles.optionTitle, { color: colors.text.primary }]}>{variant.title}</Text>
                    <Text style={[styles.optionPrice, { color: colors.text.secondary }]}>{available ? priceLabel(variant) : 'Sold out'}</Text>
                  </Touchable>
                );
              })}
            </ScrollView>
            {error && <Text accessibilityRole="alert" style={[styles.error, { color: colors.status.danger.text }]}>{error}</Text>}
            <Touchable
              onPress={confirmSelection}
              disabled={!selectedVariant || isBusy || isMutating}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityState={{ disabled: !selectedVariant || isBusy || isMutating, busy: isBusy }}
              style={[styles.confirm, { backgroundColor: selectedVariant ? colors.action.primary : colors.action.primaryDisabled }]}
            >
              {isBusy ? <ActivityIndicator color={colors.action.onPrimary} /> : (
                <>
                  <Ionicons name="bag-add-outline" size={20} color={selectedVariant ? colors.action.onPrimary : colors.action.onPrimaryDisabled} />
                  <Text style={[styles.confirmText, { color: selectedVariant ? colors.action.onPrimary : colors.action.onPrimaryDisabled }]}>Add to cart{selectedVariant ? ` · ${priceLabel(selectedVariant)}` : ''}</Text>
                </>
              )}
            </Touchable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  buttonWrap: { minWidth: 64, height: 44, justifyContent: 'center' },
  // Only the circle's width in the layout, so narrow cards keep room for the price.
  buttonWrapCompact: { minWidth: 32, height: 44, justifyContent: 'center' },
  buttonCompact: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    minWidth: 64,
    height: 32,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 10,
  },
  buttonIcon: { marginTop: -0.5 },
  buttonText: { ...typography.labelSmall, ...font('semibold') },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '80%', borderTopLeftRadius: shape.sheet, borderTopRightRadius: shape.sheet, paddingHorizontal: 24, paddingTop: 24 },
  header: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 20, gap: 12 },
  heading: { flex: 1 },
  title: { ...typography.titleLarge },
  productName: { ...typography.body, marginTop: 6 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  options: { flexShrink: 1 },
  optionsContent: { gap: 10, paddingBottom: 4 },
  option: { minHeight: 56, padding: 14, borderWidth: 1, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionTitle: { flex: 1, ...typography.label },
  optionPrice: { ...typography.bodySmall },
  error: { marginTop: 12, ...typography.bodySmall },
  confirm: { minHeight: 52, padding: 14, borderRadius: shape.button, marginTop: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  confirmText: { flexShrink: 1, ...typography.labelLarge },
});
