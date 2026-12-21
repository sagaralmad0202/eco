import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text, TextInput } from '@/components/ui/text';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { DiamondRule, EcoLogo, headingFace, MAX_CONTENT_WIDTH, useEditorialLayout } from '@/components/home/editorial/primitives';
import { FadeImage } from '@/components/ui/fade-image';
import { Reveal, RollingText } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Touchable } from '@/components/ui/touchable';
import { haptics, lightColors, spring, useAppTheme } from '@/theme';
import { checkoutApi, ShippingAddress, CheckoutOrder, SavedCard } from '@/services/checkout-api';
import { cartApi } from '@/services/cart-api';
import { formatInr } from '@/utils/currency';

/**
 * Checkout in the HiFashion kit's style (Figma 973:15334): the kit header, a tracked CHECKOUT
 * title over the diamond rule, the bag's items with round −/+ steppers, the delivery row,
 * EST. TOTAL and a black CHECKOUT bar; a new address is the kit's ADD SHIPPING ADDRESS step
 * (973:15352) with + ADD NOW. Eco's delivery address (saved or new), stock check,
 * order and Razorpay payment are unchanged; the address uses the kit's underlined fields.
 */

/** The chosen address's radio dot springs in. */
const RADIO_DOT_ENTERING = ZoomIn.springify().damping(spring.snappy.damping ?? 20).stiffness(spring.snappy.stiffness ?? 300).reduceMotion(ReduceMotion.System);

type AddressFields = {
  fullName: string;
  /** The kit's form asks for first and last name; they are joined into the address's full name. */
  lastName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
};

const emptyAddress: AddressFields = {
  fullName: '', lastName: '', phone: '', line1: '', line2: '', city: '', state: '', postalCode: '',
};
const ADDRESS_PAGE_SIZE = 3;

/**
 * Payment methods the shopper can pick (kit 973:15426). Eco never sees card numbers, expiry or
 * CVV: the choice only preselects that method on Razorpay's secure checkout.
 */
const PAY_METHODS = [
  { id: 'upi', razorpay: 'upi', label: 'UPI', note: 'Google Pay, PhonePe, Paytm or any UPI app', icon: 'phone-portrait-outline' },
  { id: 'credit', label: 'Credit card', note: 'Opens Razorpay’s secure card form', icon: 'card-outline', razorpay: 'card' },
  { id: 'debit', label: 'Debit card', note: 'Opens Razorpay’s secure card form', icon: 'card-outline', razorpay: 'card' },
  { id: 'netbanking', razorpay: 'netbanking', label: 'Net banking', note: 'All major Indian banks', icon: 'business-outline' },
  { id: 'wallet', razorpay: 'wallet', label: 'Wallet', note: 'Paytm, Mobikwik and more', icon: 'wallet-outline' },
  { id: 'any', razorpay: null, label: 'Any method on Razorpay', note: 'Choose on Razorpay’s screen', icon: 'shield-checkmark-outline' },
] as const;
type PayMethodId = (typeof PAY_METHODS)[number]['id'] | 'saved';

/** "Visa •••• 4242" — the most eco ever shows of a saved card. */
function savedCardLabel(card: SavedCard) {
  return `${card.network || 'Card'} •••• ${card.last4 || '····'}`;
}

function idempotencyKey() {
  return `mobord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function getErrorMessage(error: any) {
  if (error?.description) return error.description;
  if (error?.message) return error.message;
  return 'Checkout could not be completed. Please try again.';
}

/** While sign-in and saved addresses load: the title, two item rows and the address lines. */
function CheckoutSkeleton() {
  const { s, gutter } = useEditorialLayout();
  return (
    <Skeleton label="Loading checkout" style={styles.flex}>
      <View style={{ paddingHorizontal: gutter, paddingTop: s(24), gap: s(20) }}>
        <View style={{ alignItems: 'center', gap: s(10) }}>
          <Bone width="40%" height={20} />
          <Bone width="50%" height={8} />
        </View>
        {[0, 1].map((key) => (
          <View key={key} style={[styles.row, { gap: s(12) }]}>
            <Bone width={s(100)} height={s(133)} />
            <View style={[styles.flex, { gap: s(8) }]}>
              <Bone width="40%" height={14} />
              <Bone width="80%" height={12} />
              <Bone width="30%" height={22} />
              <Bone width="25%" height={14} />
            </View>
          </View>
        ))}
        <Bone width="45%" height={16} />
        <Bone width="90%" height={12} />
        <Bone width="70%" height={12} />
      </View>
    </Skeleton>
  );
}

export default function CheckoutScreen() {
  const router = useRouter();
  const { colors: tokens, isDark } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { items, cartCount, shippingFee, total, refreshCart, updateQuantity } = useCart();
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [visibleAddressCount, setVisibleAddressCount] = useState(ADDRESS_PAGE_SIZE);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [fields, setFields] = useState<AddressFields>({
    ...emptyAddress,
    fullName: (user?.fullName ?? '').trim().split(/\s+/)[0] ?? '',
    lastName: (user?.fullName ?? '').trim().split(/\s+/).slice(1).join(' '),
    phone: user?.phone ?? '',
  });
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(true);
  const [addressLoadError, setAddressLoadError] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [showNewAddress, setShowNewAddress] = useState(false);
  /** The kit's steps: the bag (973:15334), then address, shipping and payment (973:15394); 'pick' chooses a saved address. */
  const [step, setStep] = useState<'bag' | 'details' | 'pick' | 'payment' | 'review'>('bag');
  /** The method picked on the PAYMENT METHOD step; it only preselects Razorpay's own screen. */
  const [payMethod, setPayMethod] = useState<PayMethodId | null>(null);
  const [draftMethod, setDraftMethod] = useState<PayMethodId>('upi');
  /** Saved cards come from Razorpay through eco's backend: network, type, last 4 and expiry only. */
  const [savedCards, setSavedCards] = useState<SavedCard[]>([]);
  const [savedCardId, setSavedCardId] = useState<string | null>(null);
  const [draftCardId, setDraftCardId] = useState<string | null>(null);
  const [cardPage, setCardPage] = useState(0);
  const paymentReturnTo = useRef<'details' | 'review'>('details');
  /** When step 2 appeared: PLACE ORDER sits where CHECKOUT was, so one tap must never press both. */
  const detailsShownAt = useRef(0);
  /** The kit's PAYMENT SUCCESS card (Figma 973:15504), shown once eco has confirmed the order. */
  const [success, setSuccess] = useState<{ orderNumber?: string; paymentId?: string } | null>(null);
  const [activeOrder, setActiveOrder] = useState<CheckoutOrder | null>(null);
  // Keep a stable key for retries of the same create-order payload, but use a
  // different key if the shopper changes delivery address. The API request
  // body contains addressId, so reusing one screen-wide key across addresses
  // correctly triggers the server's payload-mismatch protection.
  const orderKeysByAddressRef = useRef(new Map<string, string>());
  const activeRef = useRef(false);

  const ink = tokens.editorial.ink;
  const body = tokens.editorial.body;
  const muted = tokens.editorial.muted;
  const rule = tokens.editorial.rule;

  const loadAddresses = useCallback(async () => {
    try {
      setIsLoadingAddresses(true);
      setAddressLoadError(null);
      const response = await checkoutApi.listAddresses();
      const saved = Array.isArray(response.data) ? response.data : [];
      setAddresses(saved);
      setShowNewAddress(false);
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
    if (showNewAddress) {
      setShowNewAddress(false);
      return;
    }
    if (step === 'pick') return setStep('details');
    if (step === 'payment') return setStep(paymentReturnTo.current);
    if (step === 'review') return setStep('details');
    if (step === 'details') return setStep('bag');
    if (router.canGoBack()) router.back();
    else router.replace('/bag');
  };

  // Android's back button steps back through the checkout steps before leaving the screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!showNewAddress && step === 'bag' && !success) return false;
      if (success) return true;
      handleBack();
      return true;
    });
    return () => sub.remove();
  });

  const saveAddress = async () => {
    const payload = {
      type: 'SHIPPING' as const,
      fullName: [fields.fullName.trim(), fields.lastName.trim()].filter(Boolean).join(' '),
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
      ['fullName', 'Add the first name'], ['phone', 'Enter a valid 10-digit mobile number'],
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
        setActiveOrder(null);
        orderKeysByAddressRef.current.clear();
        try {
          await refreshCart();
        } catch {
          // The payment is verified; a cart refresh failure must not block navigation.
        }
        setSuccess({ orderNumber: paymentOrder.orderNumber ?? order.orderNumber });
        return;
      }

      const contact = fields.phone.replace(/\D/g, '').slice(-10) || addresses.find((address) => address.id === addressId)?.phone || user?.phone || '';
      // Saved cards: Razorpay keeps them under the user's customer. If that lookup fails
      // (or the server doesn't have it yet) payment goes ahead exactly as before.
      let customerId: string | undefined;
      try {
        customerId = (await checkoutApi.getPaymentCustomer()).data?.customerId || undefined;
      } catch {
        customerId = undefined;
      }
      const result = await RazorpayCheckout.open({
        ...(customerId ? { customer_id: customerId, save: 1 as const, remember_customer: true } : {}),
        key: paymentOrder.keyId,
        amount: String(paymentOrder.amount),
        currency: paymentOrder.currency,
        name: 'eco',
        description: `Order ${paymentOrder.orderNumber}`,
        order_id: paymentOrder.razorpayOrderId,
        prefill: {
          name: [fields.fullName, fields.lastName].filter(Boolean).join(' ') || addresses.find((address) => address.id === addressId)?.fullName || user?.fullName || '',
          email: user?.email ?? '',
          contact: contact ? `91${contact.slice(-10)}` : '',
          ...(() => {
            // Credit and debit both open Razorpay's card form; eco never sees the card details.
            const method = payMethod === 'saved' ? 'card' : PAY_METHODS.find((m) => m.id === payMethod)?.razorpay;
            return method ? { method } : {};
          })(),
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
        setSuccess({ orderNumber: order.orderNumber, paymentId: result.razorpay_payment_id });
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

  /** "+ ADD NOW" on the address step: saves the address (same checks as before) and returns to checkout with it chosen. */
  const handleAddNow = async () => {
    if (isSavingAddress) return;
    setIsSavingAddress(true);
    try {
      await saveAddress();
      haptics.success();
      Toast.success('Address added', 1.5);
    } catch (error) {
      haptics.error();
      Toast.fail(getErrorMessage(error), 3);
    } finally {
      setIsSavingAddress(false);
    }
  };

  /** CHECKOUT on the bag moves on to address, shipping and payment; with no address yet it opens the address form. */
  const handleCheckout = () => {
    if (items.length === 0) return;
    haptics.light();
    detailsShownAt.current = Date.now();
    setStep('details');
    if (addresses.length === 0 && !addressLoadError) setShowNewAddress(true);
  };

  const handleUpdateQty = async (id: string, quantity: number, stock?: number) => {
    if (updatingItemId || quantity < 1) return;
    if (activeOrder) {
      Toast.info('This payment retry uses the bag as it was when the order was created.', 2.5);
      return;
    }
    if (stock !== undefined && quantity > stock) {
      haptics.warning();
      Toast.info(`Only ${stock} item${stock === 1 ? '' : 's'} in stock`, 1.5);
      return;
    }
    try {
      haptics.light();
      setUpdatingItemId(id);
      const res = await updateQuantity(id, quantity);
      if (!res.success) Toast.fail(res.error || 'Failed to update quantity', 2);
    } catch (err: any) {
      Toast.fail(err?.message || 'Network error updating bag', 2);
    } finally {
      setUpdatingItemId(null);
    }
  };

  /** The kit's underlined field: placeholder as the label, a hairline under it. */
  const input = (key: keyof AddressFields, label: string, wide = true, keyboardType: 'default' | 'phone-pad' | 'number-pad' = 'default') => (
    <View key={key} style={[styles.field, !wide && styles.halfField]}>
      <TextInput
        accessibilityLabel={label}
        value={fields[key]}
        onChangeText={(value) => updateField(key, value)}
        placeholder={label}
        placeholderTextColor={muted}
        keyboardType={keyboardType}
        autoCapitalize={key === 'postalCode' || key === 'phone' ? 'none' : 'words'}
        maxLength={key === 'phone' ? 10 : key === 'postalCode' ? 6 : undefined}
        style={[headingFace, styles.textInput, { color: ink, borderBottomColor: rule, fontSize: fs(14), minHeight: Math.max(44, s(44)) }]}
      />
    </View>
  );

  // The header (and its back button) stays put; only the body waits.
  const isBooting = isAuthLoading || isLoadingAddresses;
  const shippingIsFree = Number(shippingFee || 0) === 0;
  const stepper = Math.max(24, s(24));
  const hairline = { height: StyleSheet.hairlineWidth, backgroundColor: rule };
  const chosenCard = savedCards.find((card) => card.id === savedCardId);
  const methodLabel = payMethod === 'saved' && chosenCard ? savedCardLabel(chosenCard) : PAY_METHODS.find((m) => m.id === payMethod)?.label ?? '';
  const loadSavedCards = () => {
    checkoutApi
      .listSavedCards()
      .then((response) => setSavedCards(Array.isArray(response.data) ? response.data : []))
      .catch(() => setSavedCards([])); // No saved cards is a normal state; the tiles just don't show.
  };
  const removeCard = (card: SavedCard) => {
    Alert.alert('Remove card', `Remove ${savedCardLabel(card)} from your saved cards?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await checkoutApi.removeSavedCard(card.id);
            setSavedCards((current) => current.filter((item) => item.id !== card.id));
            if (draftCardId === card.id) { setDraftCardId(null); setDraftMethod('credit'); }
            if (savedCardId === card.id) { setSavedCardId(null); setPayMethod(null); }
            Toast.success('Card removed', 1.5);
          } catch (error) {
            Toast.fail(getErrorMessage(error), 3);
          }
        },
      },
    ]);
  };
  const openPayment = (from: 'details' | 'review') => {
    if (activeOrder) return editLocked();
    paymentReturnTo.current = from;
    setDraftMethod(payMethod ?? 'upi');
    setDraftCardId(savedCardId);
    loadSavedCards();
    setStep('payment');
  };
  const renderItems = () => (
    items.map((item) => {
                  const product = item.product;
                  const name = product?.name || 'Product details unavailable';
                  const brand = product?.brand?.trim();
                  const stock = item.variant?.stock;
                  const busy = updatingItemId === item.id;
                  const locked = !!activeOrder || isPaying;
                  const canDecrement = item.quantity > 1 && !busy && !locked;
                  const canIncrement = (stock === undefined || item.quantity < stock) && !busy && !locked;
                  return (
                    <View key={item.id} style={[styles.row, { gap: s(12), marginBottom: s(16), alignItems: 'flex-start' }]}>
                      <View style={[styles.photo, { width: s(100), height: s(133), backgroundColor: tokens.editorial.band }]}>
                        {product?.image ? (
                          <FadeImage source={{ uri: product.image }} style={StyleSheet.absoluteFill} displayWidth={s(100)} />
                        ) : (
                          <Ionicons name="bag-handle-outline" size={24} color={muted} />
                        )}
                      </View>
                      <View style={[styles.flex, { paddingTop: s(6) }]}>
                        {brand ? (
                          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.15 }]}>{brand.toUpperCase()}</Text>
                        ) : null}
                        <Text numberOfLines={2} maxFontSizeMultiplier={1.5} style={[headingFace, { color: body, fontSize: fs(12), lineHeight: fs(12) * 1.5, marginTop: brand ? s(4) : 0 }]}>{name}</Text>
                        {item.variant?.title ? (
                          <Text numberOfLines={1} style={[headingFace, { color: muted, fontSize: fs(11), marginTop: s(2) }]}>{item.variant.title}</Text>
                        ) : null}
                        <View style={[styles.row, { marginTop: s(10), gap: s(4) }]}>
                          <Touchable accessibilityRole="button" accessibilityLabel={`Decrease ${name} quantity`} disabled={!canDecrement} onPress={() => handleUpdateQty(item.id, item.quantity - 1, stock)} style={styles.stepTouch}>
                            <View style={[styles.stepCircle, { width: stepper, height: stepper, borderRadius: stepper / 2, borderColor: rule, opacity: canDecrement ? 1 : 0.4 }]}>
                              <Ionicons name="remove-outline" size={14} color={body} />
                            </View>
                          </Touchable>
                          <View style={[styles.qty, { minWidth: s(16) }]}>
                            {busy ? <ActivityIndicator size="small" color={ink} /> : (
                              <Text accessibilityLabel={`Quantity ${item.quantity}`} style={[headingFace, { color: ink, fontSize: fs(14) }]}>{item.quantity}</Text>
                            )}
                          </View>
                          <Touchable accessibilityRole="button" accessibilityLabel={`Increase ${name} quantity`} disabled={!canIncrement} onPress={() => handleUpdateQty(item.id, item.quantity + 1, stock)} style={styles.stepTouch}>
                            <View style={[styles.stepCircle, { width: stepper, height: stepper, borderRadius: stepper / 2, borderColor: rule, opacity: canIncrement ? 1 : 0.4 }]}>
                              <Ionicons name="add-outline" size={14} color={body} />
                            </View>
                          </Touchable>
                        </View>
                        <Text style={[headingFace, { color: tokens.editorial.price, fontSize: fs(15), marginTop: s(6) }]}>{formatInr(item.lineTotal || 0)}</Text>
                      </View>
                    </View>
                  );
                })
  );
  const smallLabel = [headingFace, { color: muted, fontSize: fs(12), letterSpacing: fs(12) * 0.2 }];
  const selectedAddress = addresses.find((address) => address.id === selectedAddressId) ?? null;
  const editLocked = () => {
    Toast.info('This payment retry uses the delivery address saved with the pending order.', 2.5);
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.editorial.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* The kit header with back in place of the menu: ←, eco, bag. */}
      <View style={{ backgroundColor: tokens.editorial.header, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
        <View style={[styles.headerBar, { height: Math.max(48, s(48)) }]}>
          <Touchable accessibilityRole="button" accessibilityLabel="Go back to shopping bag" activeOpacity={0.6} onPress={handleBack} style={[styles.headerIcon, { left: s(28) - 24 }]}>
            <Ionicons name="arrow-back-outline" size={Math.max(22, s(23))} color={tokens.editorial.logo} />
          </Touchable>
          <EcoLogo scale={0.76} />
          <Touchable
            accessibilityRole="button"
            accessibilityLabel={cartCount > 0 ? `Open bag, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Open bag'}
            activeOpacity={0.6}
            onPress={() => router.push('/bag')}
            style={[styles.headerIcon, { right: s(35) - 24 }]}
          >
            <Ionicons name="bag-outline" size={Math.max(20, s(21))} color={tokens.editorial.logo} />
            {cartCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: tokens.editorial.accent }]}>
                <Text style={[headingFace, { color: '#FFFFFF', fontSize: 10 }]}>{cartCount > 99 ? '99+' : cartCount}</Text>
              </View>
            ) : null}
          </Touchable>
        </View>
      </View>

      {isBooting ? <CheckoutSkeleton /> : (
      // Keyboard avoidance uses "padding" on Android too: the app draws edge-to-edge there.
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <View style={[styles.flex, styles.column]}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: s(24), paddingBottom: s(24) }}
            showsVerticalScrollIndicator={false}
          >
            <Reveal key={showNewAddress ? 'address' : step} style={{ alignItems: 'center', marginBottom: s(20) }}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink, fontSize: fs(18), letterSpacing: fs(18) * 0.25, textAlign: 'center' }]}>
                {showNewAddress ? 'ADD SHIPPING ADDRESS' : step === 'pick' ? 'SHIPPING ADDRESS' : step === 'payment' ? 'PAYMENT METHOD' : 'CHECKOUT'}
              </Text>
              <DiamondRule color={muted} style={{ marginTop: s(6) }} />
            </Reveal>

            {showNewAddress ? (
              // Figma 973:15352: underlined fields, then + ADD NOW.
              <View style={{ gap: s(8) }}>
                <View style={[styles.row, { gap: s(16) }]}>{input('fullName', 'First name', false)}{input('lastName', 'Last name', false)}</View>
                {input('line1', 'Address')}
                {input('line2', 'Landmark (optional)')}
                {input('city', 'City')}
                <View style={[styles.row, { gap: s(16) }]}>{input('state', 'State', false)}{input('postalCode', 'PIN code', false, 'number-pad')}</View>
                {input('phone', 'Phone number', true, 'phone-pad')}
              </View>
            ) : step === 'pick' ? (
              // Choosing among saved addresses (the kit's › on the address).
              <View style={{ gap: s(8) }}>
                {addresses.slice(0, visibleAddressCount).map((address) => {
                  const selected = address.id === selectedAddressId;
                  return (
                    <Touchable
                      key={address.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      onPress={() => {
                        if (activeOrder && address.id !== selectedAddressId) return editLocked();
                        haptics.selection();
                        setSelectedAddressId(address.id);
                        setStep('details');
                      }}
                      activeOpacity={0.8}
                      style={[styles.row, { gap: s(12), alignItems: 'flex-start', paddingVertical: s(10), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: rule }]}
                    >
                      <View style={[styles.radio, { borderColor: selected ? ink : rule, marginTop: s(2) }]}>
                        {selected ? <Animated.View entering={RADIO_DOT_ENTERING} style={[styles.radioDot, { backgroundColor: ink }]} /> : null}
                      </View>
                      <AddressLines address={address} />
                    </Touchable>
                  );
                })}
                {addresses.length > visibleAddressCount ? (
                  <Touchable accessibilityRole="button" onPress={() => setVisibleAddressCount((current) => current + ADDRESS_PAGE_SIZE)} style={styles.textButton}>
                    <Text style={[headingFace, { color: ink, fontSize: fs(13), textDecorationLine: 'underline' }]}>
                      Show {Math.min(ADDRESS_PAGE_SIZE, addresses.length - visibleAddressCount)} more addresses
                    </Text>
                  </Touchable>
                ) : null}
                <AddAddressPill />
              </View>
            ) : step === 'payment' ? (
              // Figma 973:15426, without card fields: eco never collects card details.
              <View style={{ gap: s(10) }}>
                {savedCards.length > 0 ? (
                  // Kit 973:15426: swipeable cards with dots. Long-press a card to remove it.
                  <View>
                    <ScrollView
                      horizontal
                      pagingEnabled
                      showsHorizontalScrollIndicator={false}
                      onMomentumScrollEnd={(event) => setCardPage(Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width - gutter * 2)))}
                    >
                      {savedCards.map((card) => {
                        const selected = draftMethod === 'saved' && draftCardId === card.id;
                        return (
                          <View key={card.id} style={{ width: width - gutter * 2, alignItems: 'center' }}>
                            <Touchable
                              accessibilityRole="radio"
                              accessibilityState={{ checked: selected }}
                              accessibilityLabel={`${savedCardLabel(card)}${card.type ? `, ${card.type} card` : ''}`}
                              accessibilityHint="Long press to remove"
                              onPress={() => { haptics.selection(); setDraftMethod('saved'); setDraftCardId(card.id); }}
                              onLongPress={() => removeCard(card)}
                              activeOpacity={0.9}
                              style={{ width: Math.min(width - gutter * 2, 320), aspectRatio: 1.6, borderRadius: s(12), backgroundColor: '#1F1F1F', padding: s(16), justifyContent: 'space-between', borderWidth: 2, borderColor: selected ? tokens.editorial.accent : 'transparent' }}
                            >
                              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                                <Text style={[headingFace, { color: '#BDBDBD', fontSize: fs(11), letterSpacing: 1 }]}>{(card.type || 'card').toUpperCase()}{card.issuer ? ` · ${card.issuer}` : ''}</Text>
                                <Text style={[headingFace, { color: '#FFFFFF', fontSize: fs(14), letterSpacing: 1 }]}>{(card.network || '').toUpperCase()}</Text>
                              </View>
                              <View>
                                <View style={[styles.row, { justifyContent: 'space-between' }]}>
                                  <Text style={[headingFace, { color: '#FFFFFF', fontSize: fs(13) }]}>{user?.fullName || ''}</Text>
                                  {card.expiryMonth && card.expiryYear ? (
                                    <Text style={[headingFace, { color: '#FFFFFF', fontSize: fs(13) }]}>{String(card.expiryMonth).padStart(2, '0')}/{String(card.expiryYear).slice(-2)}</Text>
                                  ) : null}
                                </View>
                                <Text style={[headingFace, { color: '#FFFFFF', fontSize: fs(17), letterSpacing: 2, marginTop: s(4) }]}>•••• •••• •••• {card.last4 || '····'}</Text>
                              </View>
                            </Touchable>
                          </View>
                        );
                      })}
                    </ScrollView>
                    {savedCards.length > 1 ? (
                      <View style={[styles.row, { justifyContent: 'center', gap: s(6), marginTop: s(10) }]}>
                        {savedCards.map((card, index) => (
                          <View key={card.id} style={{ width: 6, height: 6, transform: [{ rotate: '45deg' }], borderWidth: 1, borderColor: index === cardPage ? tokens.editorial.accent : muted, backgroundColor: index === cardPage ? tokens.editorial.accent : 'transparent' }} />
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {/* + ADD CARD: Razorpay's own card form opens at PLACE ORDER, with saving on. */}
                <Touchable
                  accessibilityRole="button"
                  accessibilityState={{ selected: draftMethod === 'credit' }}
                  onPress={() => { haptics.selection(); setDraftMethod('credit'); setDraftCardId(null); }}
                  activeOpacity={0.8}
                  style={[styles.row, { justifyContent: 'center', gap: s(10), minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: draftMethod === 'credit' || draftMethod === 'debit' ? ink : rule, marginTop: s(6), marginBottom: s(6) }]}
                >
                  <Ionicons name="add" size={20} color={ink} />
                  <Text style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.2 }]}>ADD CARD</Text>
                </Touchable>
                <Text style={[headingFace, { color: muted, fontSize: fs(11), lineHeight: fs(11) * 1.5, marginBottom: s(4) }]}>
                  A new card is entered and saved on Razorpay’s secure screen at PLACE ORDER.
                </Text>

                {PAY_METHODS.map((method) => {
                  const selected = method.id === draftMethod;
                  return (
                    <Touchable
                      key={method.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      onPress={() => { haptics.selection(); setDraftMethod(method.id); setDraftCardId(null); }}
                      activeOpacity={0.8}
                      style={[styles.row, { gap: s(12), paddingVertical: s(12), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: rule }]}
                    >
                      <Ionicons name={method.icon} size={20} color={body} />
                      <View style={styles.flex}>
                        <Text style={[headingFace, { color: ink, fontSize: fs(14) }]}>{method.label}</Text>
                        <Text style={[headingFace, { color: muted, fontSize: fs(11), marginTop: s(2) }]}>{method.note}</Text>
                      </View>
                      <View style={[styles.radio, { borderColor: selected ? ink : rule }]}>
                        {selected ? <Animated.View entering={RADIO_DOT_ENTERING} style={[styles.radioDot, { backgroundColor: ink }]} /> : null}
                      </View>
                    </Touchable>
                  );
                })}
                <Text style={[headingFace, { color: muted, fontSize: fs(11), lineHeight: fs(11) * 1.5, marginTop: s(4) }]}>
                  You pay on Razorpay’s secure screen. eco never sees or stores your card details.
                </Text>
              </View>
            ) : step === 'review' ? (
              // Figma 973:15477: address, payment method and items, then PLACE ORDER.
              <View>
                {selectedAddress ? (
                  <Touchable accessibilityRole="button" accessibilityLabel="Change address" onPress={() => setStep('details')} activeOpacity={0.7} style={[styles.row, { gap: s(12), paddingBottom: s(14) }]}>
                    <AddressLines address={selectedAddress} />
                    <Ionicons name="chevron-forward" size={18} color={body} />
                  </Touchable>
                ) : null}
                <View style={hairline} />
                <Touchable accessibilityRole="button" accessibilityLabel="Change payment method" onPress={() => openPayment('review')} activeOpacity={0.7} style={[styles.row, { gap: s(12), paddingVertical: s(16) }]}>
                  <Ionicons name={payMethod === 'saved' ? 'card' : PAY_METHODS.find((m) => m.id === payMethod)?.icon ?? 'card-outline'} size={22} color={tokens.editorial.accent} />
                  <Text style={[headingFace, styles.flex, { color: body, fontSize: fs(14) }]}>{methodLabel}</Text>
                  <Ionicons name="chevron-forward" size={18} color={body} />
                </Touchable>
                <View style={hairline} />
                <View style={[styles.row, { gap: s(12), paddingVertical: s(16) }]}>
                  <Ionicons name="car-outline" size={20} color={body} />
                  <Text style={[headingFace, styles.flex, { color: body, fontSize: fs(14) }]}>Home delivery</Text>
                  <Text style={[headingFace, { color: body, fontSize: fs(14) }]}>{shippingIsFree ? 'Free' : formatInr(shippingFee)}</Text>
                </View>
                <View style={[hairline, { marginBottom: s(16) }]} />
                {renderItems()}
              </View>
            ) : step === 'details' ? (
              // Figma 973:15394: shipping address, shipping method, payment method.
              <View style={{ gap: s(10) }}>
                <Text style={smallLabel}>SHIPPING ADDRESS</Text>
                {selectedAddress ? (
                  <Touchable
                    accessibilityRole="button"
                    accessibilityLabel={`Delivering to ${selectedAddress.fullName}. Change address`}
                    disabled={addresses.length < 2}
                    onPress={() => (activeOrder ? editLocked() : setStep('pick'))}
                    activeOpacity={0.7}
                    style={[styles.row, { gap: s(12), paddingLeft: s(14), paddingVertical: s(4) }]}
                  >
                    <AddressLines address={selectedAddress} />
                    {addresses.length > 1 ? <Ionicons name="chevron-forward" size={18} color={body} /> : null}
                  </Touchable>
                ) : null}
                {addressLoadError && addresses.length === 0 ? (
                  <View style={{ gap: s(4) }}>
                    <Text style={[headingFace, { color: tokens.status.danger.text, fontSize: fs(13) }]}>Saved addresses couldn’t load. {addressLoadError}</Text>
                    <View style={[styles.row, { gap: s(20) }]}>
                      <Touchable accessibilityRole="button" onPress={loadAddresses} style={styles.textButton}>
                        <Text style={[headingFace, { color: ink, fontSize: fs(13), textDecorationLine: 'underline' }]}>Try again</Text>
                      </Touchable>
                      <Touchable accessibilityRole="button" onPress={() => { setAddressLoadError(null); setShowNewAddress(true); }} style={styles.textButton}>
                        <Text style={[headingFace, { color: muted, fontSize: fs(13), textDecorationLine: 'underline' }]}>Add address instead</Text>
                      </Touchable>
                    </View>
                  </View>
                ) : (
                  <AddAddressPill />
                )}

                <Text style={[smallLabel, { marginTop: s(18) }]}>SHIPPING METHOD</Text>
                <View style={[styles.row, styles.pill, { backgroundColor: tokens.editorial.chip, minHeight: Math.max(44, s(44)), paddingHorizontal: s(16) }]}>
                  <Text style={[headingFace, styles.flex, { color: body, fontSize: fs(14) }]}>Home delivery</Text>
                  <Text style={[headingFace, { color: body, fontSize: fs(12), letterSpacing: 1 }]}>{shippingIsFree ? 'FREE' : formatInr(shippingFee)}</Text>
                </View>

                <Text style={[smallLabel, { marginTop: s(18) }]}>PAYMENT METHOD</Text>
                <Touchable
                  accessibilityRole="button"
                  accessibilityLabel={payMethod ? `Payment method ${methodLabel}. Change` : 'Select payment method'}
                  onPress={() => openPayment('details')}
                  activeOpacity={0.7}
                  style={[styles.row, styles.pill, { backgroundColor: tokens.editorial.chip, minHeight: Math.max(44, s(44)), paddingHorizontal: s(16) }]}
                >
                  <Text style={[headingFace, styles.flex, { color: payMethod ? body : muted, fontSize: fs(14) }]}>{payMethod ? methodLabel : 'select payment method'}</Text>
                  <Ionicons name="chevron-down" size={16} color={body} />
                </Touchable>
              </View>
            ) : (
              // Figma 973:15334: the bag with steppers, the delivery row.
              <>
                {renderItems()}
                <View style={hairline} />
                <View style={[styles.row, { gap: s(12), paddingVertical: s(16) }]}>
                  <Ionicons name="car-outline" size={20} color={body} />
                  <Text style={[headingFace, styles.flex, { color: body, fontSize: fs(14) }]}>Delivery</Text>
                  <Text style={[headingFace, { color: body, fontSize: fs(14) }]}>{shippingIsFree ? 'Free' : formatInr(shippingFee)}</Text>
                </View>
                <View style={hairline} />
              </>
            )}
          </ScrollView>

          {showNewAddress || step === 'pick' || step === 'payment' ? null : (
            <View style={[styles.row, { justifyContent: 'space-between', paddingHorizontal: gutter, paddingVertical: s(16) }]}>
              <Text style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.2 }]}>{step === 'bag' ? 'EST. TOTAL' : 'TOTAL'}</Text>
              <RollingText style={[headingFace, { color: tokens.editorial.price, fontSize: fs(16), letterSpacing: 1 }]}>{formatInr(total || '0')}</RollingText>
            </View>
          )}
        </View>

        {showNewAddress ? (
          BlackBar({ icon: 'add', label: 'ADD NOW', busy: isSavingAddress, a11y: 'Add this address', onPress: handleAddNow })
        ) : step === 'payment' ? (
          BlackBar({
            icon: 'checkmark',
            label: 'USE THIS METHOD',
            a11y: 'Use this payment method',
            onPress: () => { haptics.light(); setPayMethod(draftMethod); setSavedCardId(draftMethod === 'saved' ? draftCardId : null); detailsShownAt.current = Date.now(); setStep(paymentReturnTo.current); },
          })
        ) : step === 'details' ? (
          BlackBar({
            icon: 'arrow-forward',
            label: 'CONTINUE',
            disabled: items.length === 0 || (!selectedAddressId && !addressLoadError),
            a11y: 'Review your order',
            onPress: () => {
              if (Date.now() - detailsShownAt.current < 800) return;
              if (!payMethod) { openPayment('review'); return; }
              detailsShownAt.current = Date.now();
              setStep('review');
            },
          })
        ) : step === 'review' ? (
          // PLACE ORDER runs eco's stock check, order and secure Razorpay payment, unchanged.
          BlackBar({
            icon: 'bag-outline',
            label: isPaying ? 'PROCESSING' : 'PLACE ORDER',
            busy: isPaying,
            disabled: items.length === 0 || (!selectedAddressId && !addressLoadError),
            a11y: `Place order and pay ${formatInr(total || '0')} securely`,
            onPress: () => {
              if (Date.now() - detailsShownAt.current < 800) return;
              void handlePayment();
            },
          })
        ) : step === 'bag' ? (
          BlackBar({ icon: 'bag-outline', label: 'CHECKOUT', disabled: items.length === 0, a11y: 'Continue to address and payment', onPress: handleCheckout })
        ) : null}
      </KeyboardAvoidingView>
      )}

      {/* The kit's PAYMENT SUCCESS card. Eco has no purchase rating, so the kit's smileys are left out. */}
      <Modal visible={!!success} transparent animationType="fade" statusBarTranslucent onRequestClose={() => router.replace('/orders')}>
        <View style={[styles.flex, { backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: gutter }]}>
          <View style={{ width: '100%', maxWidth: 360, backgroundColor: tokens.editorial.page, paddingHorizontal: s(16), paddingTop: s(28), paddingBottom: s(16), alignItems: 'center' }}>
            <Touchable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.replace('/orders')} style={{ position: 'absolute', top: s(6), right: s(6), padding: s(8) }}>
              <Ionicons name="close" size={20} color={ink} />
            </Touchable>
            <Text accessibilityRole="header" style={[headingFace, { color: ink, fontSize: fs(18), letterSpacing: fs(18) * 0.25, textAlign: 'center' }]}>PAYMENT SUCCESS</Text>
            <View style={{ marginTop: s(22), marginBottom: s(18) }}>
              <Ionicons name="checkmark-circle-outline" size={s(52)} color={tokens.editorial.accent} />
              <Ionicons name="sparkles-outline" size={s(18)} color={tokens.editorial.accent} style={{ position: 'absolute', top: -s(8), right: -s(12) }} />
            </View>
            <Text style={[headingFace, { color: ink, fontSize: fs(16), textAlign: 'center' }]}>Your payment was successful</Text>
            {success?.orderNumber ? (
              <Text style={[headingFace, { color: body, fontSize: fs(12), marginTop: s(4) }]}>Order {success.orderNumber}</Text>
            ) : null}
            {success?.paymentId ? (
              <Text selectable style={[headingFace, { color: muted, fontSize: fs(12), marginTop: s(2) }]}>Payment ID {success.paymentId}</Text>
            ) : null}
            <DiamondRule color={muted} style={{ marginTop: s(16), marginBottom: s(22) }} />
            <View style={[styles.row, { gap: s(8), alignSelf: 'stretch' }]}>
              <Touchable accessibilityRole="button" onPress={() => router.replace('/orders')} style={[styles.flex, { backgroundColor: tokens.editorial.button, minHeight: 44, alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={[headingFace, { color: tokens.editorial.onButton, fontSize: fs(13), letterSpacing: 1 }]}>VIEW ORDER</Text>
              </Touchable>
              <Touchable accessibilityRole="button" onPress={() => router.replace('/')} style={[styles.flex, { borderWidth: StyleSheet.hairlineWidth, borderColor: rule, minHeight: 44, alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={[headingFace, { color: ink, fontSize: fs(13), letterSpacing: 1 }]}>BACK TO HOME</Text>
              </Touchable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );

  /** A saved address the kit's way: name, then the lines and the phone in smaller type. */
  function AddressLines({ address }: { address: ShippingAddress }) {
    return (
      <View style={styles.flex}>
        <Text style={[headingFace, { color: ink, fontSize: fs(15) }]}>
          {address.fullName}{address.isDefault ? <Text style={[headingFace, { color: muted, fontSize: fs(10), letterSpacing: 1 }]}>{'   DEFAULT'}</Text> : null}
        </Text>
        <Text style={[headingFace, { color: body, fontSize: fs(12), lineHeight: fs(12) * 1.6, marginTop: s(2) }]}>
          {[address.line1, address.line2].filter(Boolean).join(', ')}
          {'\n'}
          {[address.city, [address.state, address.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
        </Text>
        <Text style={[headingFace, { color: body, fontSize: fs(12), marginTop: s(2) }]}>{address.phone}</Text>
      </View>
    );
  }

  /** The kit's grey "Add shipping address  +" row. */
  function AddAddressPill() {
    return (
      <Touchable
        accessibilityRole="button"
        onPress={() => (activeOrder ? editLocked() : setShowNewAddress(true))}
        activeOpacity={0.7}
        style={[styles.row, styles.pill, { backgroundColor: tokens.editorial.chip, minHeight: Math.max(44, s(44)), paddingHorizontal: s(16) }]}
      >
        <Text style={[headingFace, styles.flex, { color: body, fontSize: fs(14) }]}>Add shipping address</Text>
        <Ionicons name="add" size={20} color={ink} />
      </Touchable>
    );
  }

  /** The kit's full-width black bar at the foot of each checkout step. */
  function BlackBar({ icon, label, busy, disabled, a11y, onPress }: {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
    busy?: boolean;
    disabled?: boolean;
    a11y: string;
    onPress: () => void;
  }) {
    const off = !!disabled || !!busy;
    return (
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityState={{ disabled: off, busy: !!busy }}
        disabled={off}
        activeOpacity={0.85}
        onPress={onPress}
        style={{ backgroundColor: tokens.editorial.button, paddingBottom: insets.bottom, opacity: disabled ? 0.5 : 1 }}
      >
        <View style={[styles.row, { justifyContent: 'center', gap: s(12), minHeight: Math.max(52, s(56)) }]}>
          {busy ? <ActivityIndicator color={tokens.editorial.onButton} /> : <Ionicons name={icon} size={20} color={tokens.editorial.onButton} />}
          <Text style={[headingFace, { color: tokens.editorial.onButton, fontSize: fs(16), letterSpacing: fs(16) * 0.2 }]}>{label}</Text>
        </View>
      </Touchable>
    );
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  headerBar: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  headerIcon: { position: 'absolute', top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 6, right: 4, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  photo: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stepTouch: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginHorizontal: -8 },
  stepCircle: { borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center' },
  qty: { alignItems: 'center', paddingHorizontal: 8 },
  textButton: { minHeight: 40, justifyContent: 'center' },
  pill: { borderRadius: 999, gap: 8 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 9, height: 9, borderRadius: 4.5 },
  field: { flex: 1 },
  halfField: { minWidth: 0 },
  textInput: { borderBottomWidth: StyleSheet.hairlineWidth * 2, paddingVertical: 10, paddingHorizontal: 0 },
});
