import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  NativeModules,
} from 'react-native';
import { Text, TextInput } from '@/components/ui/text';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { Button } from '@/components/ui/button';
import { Reveal, RollingText, staggerDelay } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Touchable } from '@/components/ui/touchable';
import { duration, font, haptics, lightColors, shape, spring, typography, useAppTheme } from '@/theme';

/** The chosen address's radio dot springs in. */
const RADIO_DOT_ENTERING = ZoomIn.springify().damping(spring.snappy.damping ?? 20).stiffness(spring.snappy.stiffness ?? 300).reduceMotion(ReduceMotion.System);
import { checkoutApi, ShippingAddress, CheckoutOrder } from '@/services/checkout-api';
import { cartApi } from '@/services/cart-api';
import { formatInr } from '@/utils/currency';

type AddressFields = {
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
};

const emptyAddress: AddressFields = {
  fullName: '', phone: '', line1: '', line2: '', city: '', state: '', postalCode: '',
};
const ADDRESS_PAGE_SIZE = 3;

function idempotencyKey() {
  return `mobord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function getErrorMessage(error: any) {
  if (error?.description) return error.description;
  if (error?.message) return error.message;
  return 'Checkout could not be completed. Please try again.';
}

/**
 * Placeholder for checkout while sign-in and saved addresses load: the delivery title, two
 * address cards, the order summary and the pay bar, where the real ones will appear.
 */
function CheckoutSkeleton({ bottomInset }: { bottomInset: number }) {
  const { colors, elevation } = useAppTheme();
  const surface = { backgroundColor: colors.surface.default, borderColor: colors.border.default };

  return (
    <Skeleton label="Loading checkout" style={styles.flex}>
      <View style={[styles.content, styles.flex]}>
        <View style={styles.titleBlock}>
          <Bone width="62%" height={28} />
          <Bone width="86%" height={14} />
        </View>
        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <Bone width="44%" height={20} />
            <Bone width={72} height={16} />
          </View>
          {[0, 1].map((key) => (
            <View key={key} style={[styles.addressCard, surface]}>
              <Bone width={20} height={20} round />
              <View style={[styles.addressCopy, styles.boneStack]}>
                <Bone width="48%" height={16} />
                <Bone width="88%" height={12} />
                <Bone width="62%" height={12} />
                <Bone width="38%" height={12} />
              </View>
            </View>
          ))}
        </View>
        <View style={styles.section}>
          <Bone width="40%" height={20} />
          <View style={[styles.summaryCard, surface]}>
            {[0, 1, 2].map((row) => (
              <View key={row} style={styles.summaryRow}>
                <Bone width="34%" height={14} />
                <Bone width="20%" height={14} />
              </View>
            ))}
            <View style={styles.summaryRow}>
              <Bone width="22%" height={18} />
              <Bone width="28%" height={22} />
            </View>
          </View>
        </View>
      </View>
      <View style={[styles.footer, elevation.bar, { backgroundColor: colors.surface.default, borderTopColor: colors.border.subtle, paddingBottom: Math.max(bottomInset, 12) }]}>
        <View style={[styles.footerPrice, styles.boneStack]}>
          <Bone width={36} height={10} />
          <Bone width={84} height={20} />
        </View>
        <Bone height={52} round style={styles.flex} />
      </View>
    </Skeleton>
  );
}

export default function CheckoutScreen() {
  const router = useRouter();
  const { colors: tokens, elevation, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { items, subtotal, shippingFee, tax, total, refreshCart } = useCart();
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [visibleAddressCount, setVisibleAddressCount] = useState(ADDRESS_PAGE_SIZE);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [fields, setFields] = useState<AddressFields>({
    ...emptyAddress,
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
  });
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(true);
  const [addressLoadError, setAddressLoadError] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [activeOrder, setActiveOrder] = useState<CheckoutOrder | null>(null);
  // Keep a stable key for retries of the same create-order payload, but use a
  // different key if the shopper changes delivery address. The API request
  // body contains addressId, so reusing one screen-wide key across addresses
  // correctly triggers the server's payload-mismatch protection.
  const orderKeysByAddressRef = useRef(new Map<string, string>());
  const activeRef = useRef(false);

  const colors = useMemo(() => ({
    page: tokens.background.canvas,
    card: tokens.surface.default,
    border: tokens.border.default,
    control: tokens.border.control,
    text: tokens.text.primary,
    muted: tokens.text.secondary,
    field: tokens.surface.muted,
  }), [tokens]);

  const loadAddresses = useCallback(async () => {
    try {
      setIsLoadingAddresses(true);
      setAddressLoadError(null);
      const response = await checkoutApi.listAddresses();
      const saved = Array.isArray(response.data) ? response.data : [];
      setAddresses(saved);
      setShowNewAddress(saved.length === 0);
      if (saved.length > 0) {
        const preferred = saved.find((address) => address.isDefault) ?? saved[0];
        setSelectedAddressId((current) => current ?? preferred.id);
      }
    } catch (error) {
      const message = getErrorMessage(error);
      setAddressLoadError(message);
      if (addresses.length === 0) setShowNewAddress(false);
      Toast.fail(`Could not load saved addresses: ${message}`, 3);
    } finally {
      setIsLoadingAddresses(false);
    }
  }, [addresses.length]);

  useEffect(() => {
    if (isAuthLoading) return;
    if (isAuthenticated) loadAddresses();
    else setIsLoadingAddresses(false);
  }, [isAuthenticated, isAuthLoading, loadAddresses]);
  useEffect(() => {
    if (!isAuthenticated && !isAuthLoading) {
      Toast.info('Sign in to continue to checkout', 2);
      router.replace('/login');
    }
  }, [isAuthenticated, isAuthLoading, router]);

  const updateField = (key: keyof AddressFields, value: string) => {
    setFields((current) => ({ ...current, [key]: value }));
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/bag');
  };

  const saveAddress = async () => {
    const payload = {
      type: 'SHIPPING' as const,
      fullName: fields.fullName.trim(),
      phone: fields.phone.replace(/\D/g, '').slice(-10),
      line1: fields.line1.trim(),
      ...(fields.line2.trim() ? { line2: fields.line2.trim() } : {}),
      city: fields.city.trim(),
      state: fields.state.trim(),
      postalCode: fields.postalCode.trim(),
      country: 'IN',
      isDefault: addresses.length === 0,
    };

    const required: Array<[keyof AddressFields, string]> = [
      ['fullName', 'Add the recipient name'], ['phone', 'Enter a valid 10-digit mobile number'],
      ['line1', 'Enter a street address'], ['city', 'Enter the city'], ['state', 'Enter the state'],
      ['postalCode', 'Enter a valid 6-digit PIN code'],
    ];
    const missing = required.find(([key]) => !fields[key].trim());
    if (missing) throw new Error(missing[1]);
    if (!/^[6-9]\d{9}$/.test(payload.phone)) throw new Error('Enter a valid 10-digit mobile number');
    if (!/^[1-9]\d{5}$/.test(payload.postalCode)) throw new Error('Enter a valid 6-digit PIN code');
    if (payload.fullName.length < 2 || payload.line1.length < 5 || payload.city.length < 2 || payload.state.length < 2) {
      throw new Error('Please check the name and address details');
    }

    const response = await checkoutApi.createAddress(payload);
    const created = response.data;
    setAddresses((current) => [created, ...current]);
    setVisibleAddressCount((current) => Math.max(current, addresses.length + 1));
    setSelectedAddressId(created.id);
    setShowNewAddress(false);
    return created.id;
  };

  const handlePayment = async () => {
    if (activeRef.current || isPaying) return;
    if (items.length === 0) {
      Toast.info('Your shopping bag is empty', 2);
      router.replace('/bag');
      return;
    }
    activeRef.current = true;
    setIsPaying(true);

    try {
      if (Platform.OS === 'web') {
        throw new Error('Secure mobile checkout is available in the installed iOS or Android app.');
      }

      let RazorpayCheckout: typeof import('react-native-razorpay').default;
      try {
        RazorpayCheckout = (await import('react-native-razorpay')).default;
        if (!RazorpayCheckout || typeof RazorpayCheckout.open !== 'function') {
          throw new Error('Razorpay open function not available');
        }
      } catch {
        throw new Error(
          'Razorpay is not available in this build. Please open the "eco-mobile" development app on your simulator instead of Expo Go.'
        );
      }

      let addressId = selectedAddressId;
      if (addressLoadError && addresses.length === 0 && !showNewAddress) {
        throw new Error('Retry loading saved addresses or choose “Add address instead” to enter one manually.');
      }
      if (showNewAddress || addresses.length === 0) addressId = await saveAddress();
      if (!addressId) throw new Error('Choose or add a delivery address to continue');

      const cartCheck = await cartApi.validateCart();
      const adjusted = cartCheck?.data?.adjustments ?? [];
      const unavailable = cartCheck?.data?.items?.some((item) => item.unavailable || item.exceedsStock);
      if (adjusted.length > 0 || unavailable) {
        await refreshCart();
        router.replace('/bag');
        throw new Error('Your bag changed because of stock availability. Review it and try again.');
      }

      let order = activeOrder;
      if (!order) {
        let orderKey = orderKeysByAddressRef.current.get(addressId);
        if (!orderKey) {
          orderKey = idempotencyKey();
          orderKeysByAddressRef.current.set(addressId, orderKey);
        }
        const orderResponse = await checkoutApi.createOrder(addressId, orderKey);
        order = orderResponse.data;
        setActiveOrder(order);
      }

      const paymentResponse = await checkoutApi.createPaymentOrder(order.id);
      const paymentOrder = paymentResponse.data;
      if (paymentOrder.reconciled && paymentOrder.confirmed) {
        haptics.success();
        Toast.success('Payment confirmed. Your order is placed.', 2.5);
        setActiveOrder(null);
        orderKeysByAddressRef.current.clear();
        try {
          await refreshCart();
        } catch {
          // The payment is verified; a cart refresh failure must not block navigation.
        }
        router.replace('/orders');
        return;
      }

      const contact = fields.phone.replace(/\D/g, '').slice(-10) || addresses.find((address) => address.id === addressId)?.phone || user?.phone || '';
      const result = await RazorpayCheckout.open({
        key: paymentOrder.keyId,
        amount: String(paymentOrder.amount),
        currency: paymentOrder.currency,
        name: 'eco',
        description: `Order ${paymentOrder.orderNumber}`,
        order_id: paymentOrder.razorpayOrderId,
        prefill: {
          name: fields.fullName || addresses.find((address) => address.id === addressId)?.fullName || user?.fullName || '',
          email: user?.email ?? '',
          contact: contact ? `91${contact.slice(-10)}` : '',
        },
        // Razorpay's sheet is always light, so it always gets the brand ink.
        theme: { color: lightColors.action.primary },
      });

      const verification = await checkoutApi.verifyPayment({
        orderId: order.id,
        razorpayPaymentId: result.razorpay_payment_id,
        razorpayOrderId: result.razorpay_order_id,
        razorpaySignature: result.razorpay_signature,
      });
      if (verification.data.stockFailure || verification.data.refundRequired) {
        setActiveOrder(null);
        orderKeysByAddressRef.current.clear();
        Alert.alert('Payment received', 'We received your payment, but the order needs support review. Please contact support with your order number.');
        return;
      }
      if (verification.data.confirmed) {
        setActiveOrder(null);
        orderKeysByAddressRef.current.clear();
        try {
          await refreshCart();
        } catch {
          // The payment is verified; a cart refresh failure must not block navigation.
        }
        haptics.success();
        Toast.success(`Order ${order.orderNumber} is confirmed.`, 2.5);
        router.replace('/orders');
      } else {
        Alert.alert('Payment processing', `Your payment is being confirmed for order ${order.orderNumber}. Check your order status shortly.`);
      }
    } catch (error: any) {
      const message = getErrorMessage(error);
      haptics.error();
      Toast.fail(message, 3);
      // A cancelled payment keeps the same order so retrying cannot reserve stock twice.
      if (error?.code === 'BAD_REQUEST_ERROR' || error?.code === 'PAYMENT_CANCELLED') {
        // Keep the pending order available for a safe retry.
      }
    } finally {
      activeRef.current = false;
      setIsPaying(false);
    }
  };

  const input = (key: keyof AddressFields, label: string, placeholder: string, wide = true, keyboardType: 'default' | 'phone-pad' | 'number-pad' = 'default') => (
    <View key={key} style={[styles.field, !wide && styles.halfField]}>
      <Text style={[styles.fieldLabel, { color: colors.muted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={fields[key]}
        onChangeText={(value) => updateField(key, value)}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={keyboardType}
        autoCapitalize={key === 'postalCode' || key === 'phone' ? 'none' : 'words'}
        maxLength={key === 'phone' ? 10 : key === 'postalCode' ? 6 : undefined}
        style={[styles.textInput, { color: colors.text, backgroundColor: colors.field, borderColor: colors.control }]}
      />
    </View>
  );

  // The header (and its back button) stays put; only the body waits.
  const isBooting = isAuthLoading || isLoadingAddresses;

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: tokens.surface.default, borderBottomColor: tokens.border.subtle }]}>
        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Go back to shopping bag"
          onPress={handleBack}
          activeOpacity={0.72}
          style={styles.backButton}
        >
          <AntDesign name="arrow-left" size={20} color={colors.text} />
        </Touchable>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.headerTitle, { color: colors.text }]}>Checkout</Text>
        <Ionicons name="lock-closed-outline" size={17} color={colors.muted} />
      </View>
      {/* Keyboard avoidance uses "padding" on Android too: the app draws edge-to-edge there, so the window no longer resizes for the keyboard. */}
      {isBooting ? <CheckoutSkeleton bottomInset={insets.bottom} /> : (
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: 20 }]}
          showsVerticalScrollIndicator
          persistentScrollbar={Platform.OS === 'android'}
        >
          <Reveal style={styles.titleBlock}>
            <Text style={[styles.title, { color: colors.text }]}>Delivery details</Text>
            <Text style={[styles.subtitle, { color: colors.muted }]}>Choose where you’d like your order delivered.</Text>
          </Reveal>

          {addresses.length > 0 && !showNewAddress && (
            <Reveal delay={staggerDelay(1)} style={styles.section}>
              <View style={styles.sectionHeading}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Saved addresses</Text>
                <Touchable accessibilityRole="button" onPress={() => {
                  if (activeOrder) {
                    Toast.info('This payment retry uses the delivery address saved with the pending order.', 2.5);
                    return;
                  }
                  setShowNewAddress(true);
                }} style={styles.addAddressButton}>
                  <AntDesign name="plus" size={14} color={colors.text} />
                  <Text style={[styles.addAddressText, { color: colors.text }]}>Add new</Text>
                </Touchable>
              </View>
              {addresses.slice(0, visibleAddressCount).map((address) => {
                const selected = address.id === selectedAddressId;
                return (
                  <Touchable key={address.id} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => {
                    if (activeOrder && address.id !== selectedAddressId) {
                      Toast.info('This payment retry uses the delivery address saved with the pending order.', 2.5);
                      return;
                    }
                    setSelectedAddressId(address.id);
                  }} activeOpacity={0.82} style={[styles.addressCard, { backgroundColor: colors.card, borderColor: selected ? colors.text : colors.border }]}>
                    <View style={[styles.radio, { borderColor: selected ? colors.text : colors.control }]}>{selected && <Animated.View entering={RADIO_DOT_ENTERING} style={[styles.radioDot, { backgroundColor: colors.text }]} />}</View>
                    <View style={styles.addressCopy}>
                      <View style={styles.addressTitleRow}>
                        <Text style={[styles.addressName, { color: colors.text }]}>{address.fullName}</Text>
                        {address.isDefault && <Text style={[styles.defaultTag, { color: colors.muted, backgroundColor: colors.field }]}>DEFAULT</Text>}
                      </View>
                      <Text numberOfLines={2} ellipsizeMode="tail" style={[styles.addressText, { color: colors.muted }]}>
                        {[address.line1, address.line2].filter(Boolean).join(', ')}
                      </Text>
                      <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.addressText, { color: colors.muted, marginTop: 3 }]}>
                        {[address.city, [address.state, address.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
                      </Text>
                      <Text numberOfLines={1} style={[styles.addressText, { color: colors.muted, marginTop: 3 }]}>{address.phone}</Text>
                    </View>
                  </Touchable>
                );
              })}
              {addresses.length > visibleAddressCount && (
                <Touchable
                  accessibilityRole="button"
                  accessibilityLabel={`Load ${Math.min(ADDRESS_PAGE_SIZE, addresses.length - visibleAddressCount)} more saved addresses`}
                  onPress={() => setVisibleAddressCount((current) => current + ADDRESS_PAGE_SIZE)}
                  activeOpacity={0.75}
                  style={[styles.loadMoreButton, { borderColor: colors.border, backgroundColor: colors.card }]}
                >
                  <Text style={[styles.loadMoreText, { color: colors.text }]}>Load {Math.min(ADDRESS_PAGE_SIZE, addresses.length - visibleAddressCount)} more addresses</Text>
                  <AntDesign name="down" size={13} color={colors.muted} />
                </Touchable>
              )}
              {visibleAddressCount > ADDRESS_PAGE_SIZE && (
                <Touchable
                  accessibilityRole="button"
                  accessibilityLabel="Show only the first three saved addresses"
                  onPress={() => setVisibleAddressCount(ADDRESS_PAGE_SIZE)}
                  activeOpacity={0.75}
                  style={styles.showLessButton}
                >
                  <Text style={[styles.loadMoreText, { color: colors.muted }]}>Show less</Text>
                  <AntDesign name="up" size={13} color={colors.muted} />
                </Touchable>
              )}
            </Reveal>
          )}

          {addressLoadError && addresses.length === 0 && !showNewAddress && (
            <View style={[styles.addressErrorCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.errorHeading}>
                <Ionicons name="alert-circle-outline" size={20} color={tokens.status.warning.text} />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Saved addresses couldn’t load</Text>
              </View>
              <Text style={[styles.addressText, { color: colors.muted }]}>{addressLoadError}</Text>
              <Touchable accessibilityRole="button" onPress={loadAddresses} activeOpacity={0.78} style={[styles.retryButton, { borderColor: colors.border }]}>
                <Text style={[styles.retryText, { color: colors.text }]}>Try again</Text>
              </Touchable>
              <Touchable accessibilityRole="button" onPress={() => { setAddressLoadError(null); setShowNewAddress(true); }} activeOpacity={0.78} style={styles.manualAddressButton}>
                <Text style={[styles.manualAddressText, { color: colors.muted }]}>Add address instead</Text>
              </Touchable>
            </View>
          )}

          {showNewAddress && !addressLoadError && (
            <View style={[styles.formCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.sectionHeading}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>{addresses.length ? 'New delivery address' : 'Add a delivery address'}</Text>
                {addresses.length > 0 && <Touchable onPress={() => setShowNewAddress(false)}><Text style={[styles.cancelText, { color: colors.muted }]}>Cancel</Text></Touchable>}
              </View>
              {input('fullName', 'Recipient name', 'Full name')}
              <View style={styles.fieldRow}>{input('phone', 'Mobile number', '10-digit number', false, 'phone-pad')}{input('postalCode', 'PIN code', '6 digits', false, 'number-pad')}</View>
              {input('line1', 'Street address', 'House / street / area')}
              {input('line2', 'Landmark (optional)', 'Apartment, suite, landmark')}
              <View style={styles.fieldRow}>{input('city', 'City', 'City', false)}{input('state', 'State', 'State', false)}</View>
            </View>
          )}

          <Reveal delay={staggerDelay(2)} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 12 }]}>Order summary</Text>
            <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.summaryRow}><Text style={[styles.summaryLabel, { color: colors.muted }]}>Items ({items.reduce((sum, item) => sum + item.quantity, 0)})</Text><Text style={[styles.summaryValue, { color: colors.text }]}>{formatInr(subtotal || '0')}</Text></View>
              <View style={styles.summaryRow}><Text style={[styles.summaryLabel, { color: colors.muted }]}>Delivery</Text><Text style={[styles.summaryValue, { color: colors.text }]}>{formatInr(shippingFee || '0')}</Text></View>
              <View style={styles.summaryRow}><Text style={[styles.summaryLabel, { color: colors.muted }]}>Taxes</Text><Text style={[styles.summaryValue, { color: colors.text }]}>{formatInr(tax || '0')}</Text></View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.summaryRow}><Text style={[styles.totalLabel, { color: colors.text }]}>Total</Text><RollingText style={[styles.totalValue, { color: colors.text }]}>{formatInr(total || '0')}</RollingText></View>
            </View>
          </Reveal>

          <View style={styles.secureNote}>
            <Ionicons name="shield-checkmark-outline" size={18} color={tokens.status.success.text} />
            <Text style={[styles.secureText, { color: colors.muted }]}>Secure payment by Razorpay. Your payment is verified by our server before the order is confirmed.</Text>
          </View>
        </ScrollView>

        <View style={[styles.footer, elevation.bar, { backgroundColor: tokens.surface.default, borderTopColor: tokens.border.subtle, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.footerPrice}><Text style={[styles.footerCaption, { color: colors.muted }]}>Total</Text><RollingText style={[styles.footerTotal, { color: colors.text }]}>{formatInr(total || '0')}</RollingText></View>
          <Button
            title="Continue to payment"
            accessibilityLabel="Continue to secure payment"
            icon="arrow-forward"
            iconPosition="trailing"
            loading={isPaying}
            disabled={items.length === 0}
            onPress={handlePayment}
            style={styles.payButton}
          />
        </View>
      </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 }, flex: { flex: 1 },
  header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  backButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, ...typography.titleLarge },
  content: { paddingHorizontal: 18, paddingTop: 20, gap: 22 }, titleBlock: { gap: 5 }, title: { ...typography.headline }, subtitle: { ...typography.body },
  section: { gap: 10 }, sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 }, sectionTitle: { ...typography.title },
  addAddressButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 8 }, addAddressText: { ...typography.label, ...font('semibold') }, cancelText: { paddingHorizontal: 8, paddingVertical: 10, ...typography.body },
  addressCard: { borderWidth: 1, borderRadius: shape.tile, padding: 16, flexDirection: 'row', gap: 12 }, radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, marginTop: 2, alignItems: 'center', justifyContent: 'center' }, radioDot: { width: 10, height: 10, borderRadius: 5 }, addressCopy: { flex: 1 }, boneStack: { gap: 6 }, addressTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }, addressName: { ...typography.labelLarge }, defaultTag: { ...typography.badge, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 1, borderRadius: 5 }, addressText: { ...typography.bodySmall },
  addressErrorCard: { borderWidth: 1, borderRadius: shape.tile, padding: 16, gap: 10 }, errorHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, retryButton: { minHeight: 44, borderRadius: shape.button, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, retryText: { ...typography.label, ...font('semibold') }, manualAddressButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center' }, manualAddressText: { ...typography.bodySmall, ...font('semibold') },
  loadMoreButton: { minHeight: 46, borderWidth: 1, borderRadius: shape.button, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }, showLessButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, loadMoreText: { ...typography.label, ...font('semibold') },
  formCard: { borderWidth: 1, borderRadius: shape.card, padding: 15, gap: 12 }, fieldRow: { flexDirection: 'row', gap: 10 }, field: { flex: 1, gap: 6 }, halfField: { minWidth: 0 }, fieldLabel: { ...typography.labelSmall, ...font('semibold') }, textInput: { height: 48, borderRadius: shape.input, borderWidth: 1, paddingHorizontal: 12, fontSize: typography.bodyLarge.fontSize },
  summaryCard: { borderWidth: 1, borderRadius: shape.card, padding: 16, gap: 14 }, summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, summaryLabel: { ...typography.body }, summaryValue: { ...typography.label, ...font('semibold') }, divider: { height: StyleSheet.hairlineWidth, marginVertical: 2 }, totalLabel: { ...typography.titleSmall }, totalValue: { ...typography.title },
  secureNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingHorizontal: 2 }, secureText: { flex: 1, ...typography.caption }, footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }, footerPrice: { gap: 2 }, footerCaption: { ...typography.micro }, footerTotal: { ...typography.title }, payButton: { flex: 1 },
});
