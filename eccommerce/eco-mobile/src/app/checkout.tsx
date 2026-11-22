import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  NativeModules,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { useTheme } from '@/hooks/use-theme';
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

export default function CheckoutScreen() {
  const router = useRouter();
  const theme = useTheme();
  const ui = useStorefrontTheme();
  const insets = useSafeAreaInsets();
  const isLight = theme.background === '#F8F7F4';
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
    page: theme.background,
    card: ui.fill_base,
    border: ui.border_color_base,
    text: ui.color_text_base,
    muted: ui.color_text_caption,
    field: ui.fill_tap,
    primary: ui.brand_primary,
    primaryText: ui.color_text_base_inverse,
  }), [theme.background, ui]);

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
        theme: { color: '#111111' },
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
        Toast.success(`Order ${order.orderNumber} is confirmed.`, 2.5);
        router.replace('/orders');
      } else {
        Alert.alert('Payment processing', `Your payment is being confirmed for order ${order.orderNumber}. Check your order status shortly.`);
      }
    } catch (error: any) {
      const message = getErrorMessage(error);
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
        style={[styles.textInput, { color: colors.text, backgroundColor: colors.field, borderColor: colors.border }]}
      />
    </View>
  );

  if (isAuthLoading || isLoadingAddresses) {
    return <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.page }]}><View style={styles.loading}><ActivityIndicator color={colors.text} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.page }]}>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      <View style={[styles.header, { backgroundColor: theme.backgroundElement, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back to shopping bag"
          onPress={handleBack}
          activeOpacity={0.72}
          style={styles.backButton}
        >
          <AntDesign name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.headerTitle, { color: colors.text }]}>Checkout</Text>
        <Ionicons name="lock-closed-outline" size={17} color={colors.muted} />
      </View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: 20 }]}
          showsVerticalScrollIndicator
          persistentScrollbar={Platform.OS === 'android'}
        >
          <View style={styles.titleBlock}>
            <Text style={[styles.title, { color: colors.text }]}>Delivery details</Text>
            <Text style={[styles.subtitle, { color: colors.muted }]}>Choose where you’d like your order delivered.</Text>
          </View>

          {addresses.length > 0 && !showNewAddress && (
            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Saved addresses</Text>
                <TouchableOpacity accessibilityRole="button" onPress={() => {
                  if (activeOrder) {
                    Toast.info('This payment retry uses the delivery address saved with the pending order.', 2.5);
                    return;
                  }
                  setShowNewAddress(true);
                }} style={styles.addAddressButton}>
                  <AntDesign name="plus" size={14} color={colors.text} />
                  <Text style={[styles.addAddressText, { color: colors.text }]}>Add new</Text>
                </TouchableOpacity>
              </View>
              {addresses.slice(0, visibleAddressCount).map((address) => {
                const selected = address.id === selectedAddressId;
                return (
                  <TouchableOpacity key={address.id} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => {
                    if (activeOrder && address.id !== selectedAddressId) {
                      Toast.info('This payment retry uses the delivery address saved with the pending order.', 2.5);
                      return;
                    }
                    setSelectedAddressId(address.id);
                  }} activeOpacity={0.82} style={[styles.addressCard, { backgroundColor: colors.card, borderColor: selected ? colors.text : colors.border }]}>
                    <View style={[styles.radio, { borderColor: selected ? colors.text : colors.border }]}>{selected && <View style={[styles.radioDot, { backgroundColor: colors.text }]} />}</View>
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
                  </TouchableOpacity>
                );
              })}
              {addresses.length > visibleAddressCount && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Load ${Math.min(ADDRESS_PAGE_SIZE, addresses.length - visibleAddressCount)} more saved addresses`}
                  onPress={() => setVisibleAddressCount((current) => current + ADDRESS_PAGE_SIZE)}
                  activeOpacity={0.75}
                  style={[styles.loadMoreButton, { borderColor: colors.border, backgroundColor: colors.card }]}
                >
                  <Text style={[styles.loadMoreText, { color: colors.text }]}>Load {Math.min(ADDRESS_PAGE_SIZE, addresses.length - visibleAddressCount)} more addresses</Text>
                  <AntDesign name="down" size={13} color={colors.muted} />
                </TouchableOpacity>
              )}
              {visibleAddressCount > ADDRESS_PAGE_SIZE && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Show only the first three saved addresses"
                  onPress={() => setVisibleAddressCount(ADDRESS_PAGE_SIZE)}
                  activeOpacity={0.75}
                  style={styles.showLessButton}
                >
                  <Text style={[styles.loadMoreText, { color: colors.muted }]}>Show less</Text>
                  <AntDesign name="up" size={13} color={colors.muted} />
                </TouchableOpacity>
              )}
            </View>
          )}

          {addressLoadError && addresses.length === 0 && !showNewAddress && (
            <View style={[styles.addressErrorCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.errorHeading}>
                <Ionicons name="alert-circle-outline" size={20} color="#B45309" />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Saved addresses couldn’t load</Text>
              </View>
              <Text style={[styles.addressText, { color: colors.muted }]}>{addressLoadError}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={loadAddresses} activeOpacity={0.78} style={[styles.retryButton, { borderColor: colors.border }]}>
                <Text style={[styles.retryText, { color: colors.text }]}>Try again</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={() => { setAddressLoadError(null); setShowNewAddress(true); }} activeOpacity={0.78} style={styles.manualAddressButton}>
                <Text style={[styles.manualAddressText, { color: colors.muted }]}>Add address instead</Text>
              </TouchableOpacity>
            </View>
          )}

          {showNewAddress && !addressLoadError && (
            <View style={[styles.formCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.sectionHeading}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>{addresses.length ? 'New delivery address' : 'Add a delivery address'}</Text>
                {addresses.length > 0 && <TouchableOpacity onPress={() => setShowNewAddress(false)}><Text style={[styles.cancelText, { color: colors.muted }]}>Cancel</Text></TouchableOpacity>}
              </View>
              {input('fullName', 'Recipient name', 'Full name')}
              <View style={styles.fieldRow}>{input('phone', 'Mobile number', '10-digit number', false, 'phone-pad')}{input('postalCode', 'PIN code', '6 digits', false, 'number-pad')}</View>
              {input('line1', 'Street address', 'House / street / area')}
              {input('line2', 'Landmark (optional)', 'Apartment, suite, landmark')}
              <View style={styles.fieldRow}>{input('city', 'City', 'City', false)}{input('state', 'State', 'State', false)}</View>
            </View>
          )}

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 12 }]}>Order summary</Text>
            <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.summaryRow}><Text style={[styles.summaryLabel, { color: colors.muted }]}>Items ({items.reduce((sum, item) => sum + item.quantity, 0)})</Text><Text style={[styles.summaryValue, { color: colors.text }]}>{formatInr(subtotal || '0')}</Text></View>
              <View style={styles.summaryRow}><Text style={[styles.summaryLabel, { color: colors.muted }]}>Delivery</Text><Text style={[styles.summaryValue, { color: colors.text }]}>{formatInr(shippingFee || '0')}</Text></View>
              <View style={styles.summaryRow}><Text style={[styles.summaryLabel, { color: colors.muted }]}>Taxes</Text><Text style={[styles.summaryValue, { color: colors.text }]}>{formatInr(tax || '0')}</Text></View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.summaryRow}><Text style={[styles.totalLabel, { color: colors.text }]}>Total</Text><Text style={[styles.totalValue, { color: colors.text }]}>{formatInr(total || '0')}</Text></View>
            </View>
          </View>

          <View style={styles.secureNote}>
            <Ionicons name="shield-checkmark-outline" size={18} color="#32805A" />
            <Text style={[styles.secureText, { color: colors.muted }]}>Secure payment by Razorpay. Your payment is verified by our server before the order is confirmed.</Text>
          </View>
        </ScrollView>

        <View style={[styles.footer, { backgroundColor: colors.page, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.footerPrice}><Text style={[styles.footerCaption, { color: colors.muted }]}>Total</Text><Text style={[styles.footerTotal, { color: colors.text }]}>{formatInr(total || '0')}</Text></View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Continue to secure payment" onPress={handlePayment} disabled={isPaying || items.length === 0} activeOpacity={0.88} style={[styles.payButton, { backgroundColor: colors.primary, opacity: isPaying ? 0.78 : 1 }]}>
            {isPaying ? <ActivityIndicator color={colors.primaryText} /> : <><Text style={[styles.payButtonText, { color: colors.primaryText }]}>Continue to payment</Text><AntDesign name="arrow-right" size={16} color={colors.primaryText} /></>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 }, flex: { flex: 1 }, loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  backButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 21, lineHeight: 28, fontWeight: '700', letterSpacing: -0.35 },
  content: { paddingHorizontal: 18, paddingTop: 20, gap: 22 }, titleBlock: { gap: 5 }, title: { fontSize: 23, lineHeight: 29, fontWeight: '700', letterSpacing: -0.4 }, subtitle: { fontSize: 14, lineHeight: 20 },
  section: { gap: 10 }, sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 }, sectionTitle: { fontSize: 17, lineHeight: 23, fontWeight: '700' },
  addAddressButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 8 }, addAddressText: { fontSize: 14, fontWeight: '600' }, cancelText: { paddingHorizontal: 8, paddingVertical: 10, fontSize: 14 },
  addressCard: { borderWidth: 1, borderRadius: 16, padding: 16, flexDirection: 'row', gap: 12 }, radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, marginTop: 2, alignItems: 'center', justifyContent: 'center' }, radioDot: { width: 10, height: 10, borderRadius: 5 }, addressCopy: { flex: 1 }, addressTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }, addressName: { fontSize: 15, fontWeight: '700' }, defaultTag: { fontSize: 9, lineHeight: 16, fontWeight: '700', letterSpacing: 0.6, overflow: 'hidden', paddingHorizontal: 7, borderRadius: 5 }, addressText: { fontSize: 13, lineHeight: 19 },
  addressErrorCard: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 }, errorHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, retryButton: { minHeight: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, retryText: { fontSize: 14, fontWeight: '600' }, manualAddressButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center' }, manualAddressText: { fontSize: 13, fontWeight: '600' },
  loadMoreButton: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }, showLessButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, loadMoreText: { fontSize: 14, fontWeight: '600' },
  formCard: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 12 }, fieldRow: { flexDirection: 'row', gap: 10 }, field: { flex: 1, gap: 6 }, halfField: { minWidth: 0 }, fieldLabel: { fontSize: 12, fontWeight: '600' }, textInput: { height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
  summaryCard: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 14 }, summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, summaryLabel: { fontSize: 14 }, summaryValue: { fontSize: 14, fontWeight: '600' }, divider: { height: StyleSheet.hairlineWidth, marginVertical: 2 }, totalLabel: { fontSize: 16, fontWeight: '700' }, totalValue: { fontSize: 18, fontWeight: '700' },
  secureNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingHorizontal: 2 }, secureText: { flex: 1, fontSize: 12, lineHeight: 18 }, footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }, footerPrice: { gap: 2 }, footerCaption: { fontSize: 11 }, footerTotal: { fontSize: 17, fontWeight: '700' }, payButton: { flex: 1, minHeight: 52, borderRadius: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }, payButtonText: { fontSize: 15, fontWeight: '700' },
});
