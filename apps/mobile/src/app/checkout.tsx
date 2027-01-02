import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { FormScrollView } from '@/components/ui/form-scroll-view';
import { Text, TextInput } from '@/components/ui/text';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { AddCardScreen } from '@/components/checkout/add-card-screen';
import { PaymentSuccess, type PaidOrder } from '@/components/checkout/payment-success';
import { hasRazorpayModule, RazorpayPage, type RazorpayPageHandle } from '@/components/checkout/razorpay-page';
import { KitBagItem, KitBlackBar } from '@/components/home/editorial/kit-bag';
import { KitIcon } from '@/components/home/editorial/kit-icon';
import { KitLineField } from '@/components/home/editorial/kit-line-field';
import { headingFace, MAX_CONTENT_WIDTH, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { StoreHeader } from '@/components/home/editorial/store-header';
import { Image } from 'expo-image';
import { Reveal, RollingText } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Touchable } from '@/components/ui/touchable';
import { haptics, lightColors, spring, useAppTheme } from '@/theme';
import { checkoutApi, ShippingAddress, CheckoutOrder, SavedCard } from '@/services/checkout-api';
import { cartApi } from '@/services/cart-api';
import { formatDeliveryDates } from '@/utils/order-display';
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
 * Payment methods the shopper can pick. The choice only preselects that method on Razorpay's
 * secure checkout; the two card rows open the card screen (AddCardScreen) instead.
 */
const PAY_METHODS = [
  { id: 'upi', razorpay: 'upi', label: 'UPI', note: 'Google Pay, PhonePe, Paytm or any UPI app', icon: 'phone-portrait-outline' },
  { id: 'credit', label: 'Credit card', note: 'Use a saved card or add a new one', icon: 'card-outline', razorpay: 'card' },
  { id: 'debit', label: 'Debit card', note: 'Use a saved card or add a new one', icon: 'card-outline', razorpay: 'card' },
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

/** Razorpay's module sometimes describes an error as JSON, which nobody should have to read. */
function razorpayMessage(description: unknown): string {
  const text = String(description);
  if (!text.trim().startsWith('{')) return text === 'undefined' ? PAYMENT_NOT_DONE : text;
  try {
    const said = JSON.parse(text);
    return said.error?.description || said.description || PAYMENT_NOT_DONE;
  } catch {
    return PAYMENT_NOT_DONE;
  }
}
const PAYMENT_NOT_DONE = 'The payment did not go through. Please try again.';

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Tells eco about a payment Razorpay has confirmed. A short loss of connection must not lose it. */
async function verifyPayment(payload: Parameters<typeof checkoutApi.verifyPayment>[0]) {
  for (let tries = 1; ; tries += 1) {
    try {
      return await checkoutApi.verifyPayment(payload);
    } catch (error: any) {
      const mayPass = !error?.status || error.status >= 500 || error.status === 429;
      if (!mayPass) throw error;
      if (tries === 3) {
        throw new Error('We received your payment but could not confirm it yet. You will not be charged twice: press the button again to check.');
      }
      await pause(tries * 1500);
    }
  }
}

const NEEDS_REVIEW = 'We received your payment, but the order needs support review. Please contact support with your order number.';

/** "over": cancelled, or its 15 minutes have passed. "refund": that too, but it was paid. */
async function orderState(orderId: string): Promise<'open' | 'over' | 'refund'> {
  try {
    const { data } = await checkoutApi.getOrder(orderId);
    const isPaid = data.paymentStatus === 'PAID';
    if (data.status === 'CANCELLED') return isPaid ? 'refund' : 'over';
    const isLate = !!data.expiresAt && Date.parse(data.expiresAt) <= Date.now();
    return data.status === 'PENDING' && !isPaid && isLate ? 'over' : 'open';
  } catch (error: any) {
    if (error?.status === 404) return 'over';
    throw error;
  }
}

function getErrorMessage(error: any) {
  if (error?.description) return razorpayMessage(error.description);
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
  const { cart, items, shippingFee, total, refreshCart, updateQuantity } = useCart();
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
  const [step, setStep] = useState<'bag' | 'details' | 'pick' | 'payment' | 'card' | 'review'>('bag');
  /** The method picked on the PAYMENT METHOD step; it only preselects Razorpay's own screen. */
  const [payMethod, setPayMethod] = useState<PayMethodId | null>(null);
  const [draftMethod, setDraftMethod] = useState<PayMethodId>('upi');
  /** Saved cards come from Razorpay through eco's backend: network, type, last 4 and expiry only. */
  const [savedCards, setSavedCards] = useState<SavedCard[]>([]);
  const [savedCardId, setSavedCardId] = useState<string | null>(null);
  const [draftCardId, setDraftCardId] = useState<string | null>(null);
  const [cardPage, setCardPage] = useState(0);
  /** A card is being verified with the bank: leaving now would lose the result. */
  const addingCard = useRef(false);
  const paymentReturnTo = useRef<'details' | 'review'>('details');
  /** When a step appeared: its button sits where the last one was, so one tap must never press both. */
  const detailsShownAt = useRef(0);
  /** The kit's PAYMENT SUCCESS card (Figma 973:15535), shown once eco has confirmed the order. */
  const [success, setSuccess] = useState<PaidOrder | null>(null);
  /** The order that waits for its payment, and what it was placed for. */
  const [placedOrder, setPlacedOrder] = useState<{ order: CheckoutOrder; attempt: string } | null>(null);
  // Keep a stable key for retries of the same create-order payload, but use a
  // different key if the shopper changes the bag, the delivery address or the code:
  // the same key would return the earlier order.
  const orderKeysByAttemptRef = useRef(new Map<string, string>());
  /** The kit's "Add promo code" row. The server checks the code when the order is placed. */
  const [promoCode, setPromoCode] = useState('');
  const [promoDraft, setPromoDraft] = useState('');
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const attemptFor = (addressId: string | null) =>
    JSON.stringify([addressId, promoCode, items.map((item) => `${item.variant?.id ?? item.id}:${item.quantity}`).sort()]);
  // Once the bag was changed on another page, paying means a new order for what is in it now.
  const activeOrder = placedOrder?.attempt === attemptFor(selectedAddressId) ? placedOrder.order : null;
  const activeRef = useRef(false);
  const razorpayPage = useRef<RazorpayPageHandle>(null);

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

  // This screen stays mounted, and addresses can be changed or removed in Account: read them again on
  // later visits. The effect above covers the first one; a failure here keeps what is already shown.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!isAuthenticated) return;
      if (!visited.current) {
        visited.current = true;
        return;
      }
      checkoutApi.listAddresses().then(
        ({ data }) => {
          setAddresses(data);
          setSelectedAddressId((current) =>
            data.some((address) => address.id === current) ? current : (data.find((address) => address.isDefault) ?? data[0])?.id ?? null,
          );
        },
        () => {},
      );
    }, [isAuthenticated]),
  );
  useEffect(() => {
    if (!isAuthenticated && !isAuthLoading) {
      Toast.info('Sign in to continue to checkout', 2);
      router.replace('/login');
    }
  }, [isAuthenticated, isAuthLoading, router]);

  const updateField = (key: keyof AddressFields, value: string) => {
    setFields((current) => ({ ...current, [key]: value }));
  };

  /** Closes the pop-up before leaving: this screen stays mounted, so it would sit over the next page. */
  const leaveSuccess = (to: '/orders' | '/') => {
    setSuccess(null);
    setPromoCode('');
    setPromoDraft('');
    setPromoOpen(false);
    setStep('bag');
    router.replace(to);
  };

  const handleBack = () => {
    if (showNewAddress) {
      setShowNewAddress(false);
      return;
    }
    if (step === 'pick') return setStep('details');
    if (step === 'card') {
      if (!addingCard.current) setStep('payment');
      return;
    }
    if (step === 'payment') return setStep(paymentReturnTo.current);
    if (step === 'review') return setStep('details');
    if (step === 'details') return setStep('bag');
    if (router.canGoBack()) router.back();
    else router.replace('/bag');
  };

  // Android's back button steps back through the checkout steps before leaving the screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (razorpayPage.current?.close()) return true;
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

      let addressId = selectedAddressId;
      if (addressLoadError && addresses.length === 0 && !showNewAddress) {
        throw new Error('Retry loading saved addresses or choose “Add address instead” to enter one manually.');
      }
      if (showNewAddress || addresses.length === 0) addressId = await saveAddress();
      if (!addressId) throw new Error('Choose or add a delivery address to continue');

      const attempt = attemptFor(addressId);
      const forgetOrder = () => {
        setPlacedOrder(null);
        orderKeysByAttemptRef.current.clear();
      };

      let order = placedOrder?.order;
      let paymentResponse: Awaited<ReturnType<typeof checkoutApi.createPaymentOrder>> | undefined;
      if (order && placedOrder?.attempt !== attempt) {
        try {
          await checkoutApi.cancelUnpaidOrder(order.id);
          order = undefined;
        } catch (error: any) {
          // Cancelled already, or paid after all: asking for its payment below tells which.
          if (error?.status !== 409 && error?.status !== 404) throw error;
        }
      }
      if (order) {
        try {
          paymentResponse = await checkoutApi.createPaymentOrder(order.id);
        } catch (error: any) {
          if (error?.status !== 409 && error?.status !== 404) throw error;
          const state = await orderState(order.id);
          if (state === 'open') throw error;
          if (state === 'refund') {
            forgetOrder();
            throw new Error(NEEDS_REVIEW);
          }
          order = undefined;
        }
      }

      if (!order) {
        // Without an earlier order the key stays: its answer may have been lost on the way.
        if (placedOrder) forgetOrder();
        // Only for a new order: one that was placed has its pieces reserved already.
        const cartCheck = await cartApi.validateCart();
        const adjusted = cartCheck?.data?.adjustments ?? [];
        const unavailable = cartCheck?.data?.items?.some((item) => item.unavailable || item.exceedsStock);
        if (adjusted.length > 0 || unavailable) {
          await refreshCart();
          router.replace('/bag');
          throw new Error('Your bag changed because of stock availability. Review it and try again.');
        }

        let orderKey = orderKeysByAttemptRef.current.get(attempt);
        if (!orderKey) {
          orderKey = idempotencyKey();
          orderKeysByAttemptRef.current.set(attempt, orderKey);
        }
        try {
          order = (await checkoutApi.createOrder(addressId, orderKey, promoCode || undefined)).data;
        } catch (error: any) {
          // A refusal is final and would be repeated for the same key.
          if (error?.status >= 400 && error.status < 500 && error.status !== 429) orderKeysByAttemptRef.current.delete(attempt);
          // The code was refused, so no order exists: back to the bag step with the reason beside the field.
          if (promoCode && /coupon/i.test(getErrorMessage(error))) {
            setPromoError(getErrorMessage(error).replace(/coupon/i, 'Promo code'));
            setPromoDraft(promoCode);
            setPromoCode('');
            setPromoOpen(true);
            setStep('bag');
          }
          throw error;
        }
        setPlacedOrder({ order, attempt });
      }

      paymentResponse ??= await checkoutApi.createPaymentOrder(order.id);
      const paymentOrder = paymentResponse.data;
      if (paymentOrder.reconciled && paymentOrder.confirmed) {
        haptics.success();
        forgetOrder();
        try {
          await refreshCart();
        } catch {
          // The payment is verified; a cart refresh failure must not block navigation.
        }
        setSuccess({ orderId: order.id, orderNumber: paymentOrder.orderNumber ?? order.orderNumber });
        return;
      }

      const contact = fields.phone.replace(/\D/g, '').slice(-10) || addresses.find((address) => address.id === addressId)?.phone || user?.phone || '';
      // Saved cards: Razorpay keeps them under the user's customer. If that lookup fails
      // (or the server doesn't have it yet) payment goes ahead exactly as before.
      // It is not waited for long, and Razorpay's web page does not use it.
      const customerId = hasRazorpayModule()
        ? await Promise.race([
            checkoutApi.getPaymentCustomer().then(({ data }) => data?.customerId || undefined, () => undefined),
            pause(5000).then(() => undefined),
          ])
        : undefined;
      // Expo Go has no Razorpay module, so there the same payment opens on Razorpay's web page.
      const razorpay = hasRazorpayModule() ? (await import('react-native-razorpay')).default : razorpayPage.current!;
      const result = await razorpay.open({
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

      const verification = await verifyPayment({
        orderId: order.id,
        razorpayPaymentId: result.razorpay_payment_id,
        razorpayOrderId: result.razorpay_order_id,
        razorpaySignature: result.razorpay_signature,
      });
      if (verification.data.stockFailure || verification.data.refundRequired) {
        forgetOrder();
        Alert.alert('Payment received', NEEDS_REVIEW);
        return;
      }
      if (verification.data.confirmed) {
        forgetOrder();
        try {
          await refreshCart();
        } catch {
          // The payment is verified; a cart refresh failure must not block navigation.
        }
        haptics.success();
        setSuccess({ orderId: order.id, orderNumber: order.orderNumber, paymentId: result.razorpay_payment_id });
      } else {
        Alert.alert('Payment processing', `Your payment is being confirmed for order ${order.orderNumber}. Check your order status shortly.`);
      }
    } catch (error: any) {
      const message = getErrorMessage(error);
      haptics.error();
      Toast.fail(message, 3);
      // The order is kept, so trying again cannot reserve the stock twice.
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

  const input = (key: keyof AddressFields, label: string, keyboardType: 'default' | 'phone-pad' | 'number-pad' = 'default') => (
    <KitLineField
      key={key}
      label={label}
      value={fields[key]}
      onChangeText={(value) => updateField(key, value)}
      keyboardType={keyboardType}
      autoCapitalize={key === 'postalCode' || key === 'phone' ? 'none' : 'words'}
      maxLength={key === 'phone' ? 10 : key === 'postalCode' ? 6 : undefined}
    />
  );
  /** Two fields side by side, 155 and 165 wide with 23 between, as on the frame. */
  const pair = (left: React.ReactNode, right: React.ReactNode) => (
    <View style={{ flexDirection: 'row', gap: s(23) }}>
      <View style={{ flex: 155 }}>{left}</View>
      <View style={{ flex: 165 }}>{right}</View>
    </View>
  );

  // The header (and its back button) stays put; only the body waits.
  const isBooting = isAuthLoading || isLoadingAddresses;
  const shippingIsFree = Number(shippingFee || 0) === 0;
  const showDelivery = !shippingIsFree || Boolean(cart?.delivery);
  const hairline = { height: 1, backgroundColor: ink, opacity: 0.1 };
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
            if (draftCardId === card.id) { setDraftCardId(null); setDraftMethod('upi'); }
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
  /** Credit card, Debit card and + ADD CARD all lead to the card screen (kit 973:15426). */
  const openCards = () => { haptics.selection(); setStep('card'); };
  const payWithSavedCard = (card: SavedCard) => {
    setPayMethod('saved');
    setSavedCardId(card.id);
    detailsShownAt.current = Date.now();
    setStep(paymentReturnTo.current);
  };
  const handleCardAdded = (card: SavedCard) => {
    setSavedCards((current) => [card, ...current.filter((item) => item.id !== card.id)]);
    payWithSavedCard(card);
  };
  const renderItems = () =>
    items.map((item, index) => {
      const product = item.product;
      const stock = item.variant?.stock;
      const locked = !!activeOrder || isPaying;
      const canIncrease = stock === undefined || item.quantity < stock;
      return (
        <View key={item.id} style={{ marginTop: index ? s(16.7) : 0 }}>
          <KitBagItem
            name={product?.name || 'Product details unavailable'}
            brand={product?.brand?.trim()}
            variant={item.variant?.title}
            image={product?.image}
            quantity={item.quantity}
            price={formatInr(item.lineTotal || 0)}
            busy={updatingItemId === item.id}
            onDecrease={item.quantity > 1 && !locked ? () => handleUpdateQty(item.id, item.quantity - 1, stock) : undefined}
            onIncrease={canIncrease && !locked ? () => handleUpdateQty(item.id, item.quantity + 1, stock) : undefined}
          />
        </View>
      );
    });
  const applyPromo = () => {
    const code = promoDraft.trim().toUpperCase();
    if (!code) return setPromoError('Enter a promo code');
    haptics.selection();
    setPromoCode(code);
    setPromoError(null);
    setPromoOpen(false);
  };
  const promoLocked = !!activeOrder || isPaying;
  /** The promo row: "Add promo code", then a field with APPLY, then the code with ✕. */
  const renderPromo = () => {
    const icon = <KitIcon name="voucher" size={s(24)} color={body} />;
    if (promoCode) {
      return (
        <View style={[styles.row, { gap: s(10), minHeight: s(44), paddingLeft: s(27), paddingRight: s(21) }]}>
          {icon}
          <View style={styles.flex}>
            <Text numberOfLines={1} style={[headingFace, { color: body, fontSize: fs(14) }]}>Promo code {promoCode}</Text>
            <Text style={[headingFace, { color: muted, fontSize: fs(12), marginTop: 2 }]}>
              {activeOrder ? 'Included in this order' : 'Any discount is taken off when you place the order'}
            </Text>
          </View>
          {promoLocked ? null : (
            <Touchable accessibilityRole="button" accessibilityLabel={`Remove promo code ${promoCode}`} onPress={() => { setPromoCode(''); setPromoDraft(''); }} style={[styles.promoTouch, { marginRight: -12 }]}>
              <KitIcon name="close" size={s(20)} color={body} />
            </Touchable>
          )}
        </View>
      );
    }
    if (!promoOpen) {
      return (
        <Touchable accessibilityRole="button" activeOpacity={0.7} disabled={promoLocked} onPress={() => { setPromoError(null); setPromoOpen(true); }} style={[styles.row, { gap: s(10), minHeight: s(44), paddingLeft: s(27), paddingRight: s(21) }]}>
          {icon}
          <Text style={[headingFace, styles.flex, { color: body, fontSize: fs(14), lineHeight: fs(14) * (16 / 14) }]}>Add promo code</Text>
        </Touchable>
      );
    }
    return (
      <View style={{ paddingLeft: s(27), paddingRight: s(9) }}>
        <View style={[styles.row, { gap: s(10), minHeight: s(44) }]}>
          {icon}
          <TextInput
            accessibilityLabel="Promo code"
            placeholder="Promo code"
            placeholderTextColor={muted}
            value={promoDraft}
            onChangeText={(value) => { setPromoDraft(value); setPromoError(null); }}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus={!promoError}
            maxLength={50}
            returnKeyType="done"
            onSubmitEditing={applyPromo}
            style={[headingFace, styles.flex, { color: ink, fontSize: fs(14), minHeight: 44 }]}
          />
          <Touchable accessibilityRole="button" accessibilityLabel="Apply promo code" onPress={applyPromo} style={styles.promoTouch}>
            <Text style={[headingFace, { color: ink, fontSize: fs(13), letterSpacing: 1.5 }]}>APPLY</Text>
          </Touchable>
        </View>
        {promoError ? <Text accessibilityLiveRegion="polite" style={[headingFace, { color: tokens.status.danger.text, fontSize: fs(12), marginLeft: s(34), marginBottom: s(8) }]}>{promoError}</Text> : null}
      </View>
    );
  };
  const renderDelivery = () => (
    <View style={[styles.row, { gap: s(10), minHeight: s(44), paddingLeft: s(27), paddingRight: s(21) }]}>
      <KitIcon name="door" size={s(24)} color={body} />
      <View style={styles.flex}>
        <Text style={[headingFace, { color: body, fontSize: fs(14), lineHeight: fs(14) * (16 / 14) }]}>Delivery</Text>
        {cart?.delivery ? (
          <Text style={[headingFace, { color: muted, fontSize: fs(12), lineHeight: fs(12) * 1.4 }]}>Expected {formatDeliveryDates(cart.delivery)}</Text>
        ) : null}
      </View>
      <Text style={[headingFace, { color: tokens.editorial.label, fontSize: fs(14), lineHeight: fs(14) * (16 / 14) }]}>{shippingIsFree ? 'Free' : formatInr(shippingFee)}</Text>
    </View>
  );
  const pillText = [headingFace, { fontSize: fs(16), lineHeight: fs(16) * (22 / 16) }];
  const smallLabel = [headingFace, { color: muted, fontSize: fs(14), lineHeight: fs(14) * (16 / 14), letterSpacing: 1 }];
  const selectedAddress = addresses.find((address) => address.id === selectedAddressId) ?? null;
  const editLocked = () => {
    Toast.info('This payment retry uses the delivery address saved with the pending order.', 2.5);
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.editorial.sheet }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <StoreHeader back={{ label: step === 'bag' && !showNewAddress ? 'Go back to shopping bag' : 'Go back', onPress: handleBack }} />

      {isBooting ? <CheckoutSkeleton /> : (
      // Keyboard avoidance uses "padding" on Android too: the app draws edge-to-edge there.
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {step === 'card' ? (
          <AddCardScreen
            savedCards={savedCards}
            phone={selectedAddress?.phone || fields.phone || user?.phone || ''}
            onAdded={handleCardAdded}
            onChoose={payWithSavedCard}
            onRemove={removeCard}
            onBusyChange={(busy) => { addingCard.current = busy; }}
            renderBar={BlackBar}
          />
        ) : (
        <View style={[styles.flex, styles.column]}>
          <FormScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: s(33.75), paddingBottom: s(16) }}
            showsVerticalScrollIndicator={false}
          >
            <Reveal key={showNewAddress ? 'address' : step} style={{ marginBottom: s(showNewAddress ? 26.4 : step === 'bag' ? 18.4 : step === 'review' ? 25.4 : 15.5) }}>
              <SectionTitle ruleTop={32.57}>
                {showNewAddress ? 'Add shipping address' : step === 'pick' ? 'Shipping address' : step === 'payment' ? 'Payment method' : 'Checkout'}
              </SectionTitle>
            </Reveal>

            {showNewAddress ? (
              // Figma 973:15352: underlined fields, then + ADD NOW.
              <View style={{ gap: s(20.5) }}>
                {pair(input('fullName', 'First name'), input('lastName', 'Last name'))}
                {input('line1', 'Address')}
                {input('line2', 'Landmark (optional)')}
                {input('city', 'City')}
                {pair(input('state', 'State'), input('postalCode', 'PIN code', 'number-pad'))}
                {input('phone', 'Phone number', 'phone-pad')}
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
                      <AddressLines address={address} showDefault />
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
              // The list of methods; the card rows open the card screen (Figma 973:15426).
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

                <Touchable
                  accessibilityRole="button"
                  onPress={openCards}
                  activeOpacity={0.8}
                  style={[styles.row, { justifyContent: 'center', gap: s(10), minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: rule, marginTop: s(6), marginBottom: s(6) }]}
                >
                  <Ionicons name="add" size={20} color={ink} />
                  <Text style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.2 }]}>ADD CARD</Text>
                </Touchable>
                <Text style={[headingFace, { color: muted, fontSize: fs(11), lineHeight: fs(11) * 1.5, marginBottom: s(4) }]}>
                  Cards are verified by your bank and saved securely with Razorpay.
                </Text>

                {PAY_METHODS.map((method) => {
                  const selected = method.id === draftMethod;
                  return (
                    <Touchable
                      key={method.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      onPress={() => {
                        if (method.razorpay === 'card') return openCards();
                        haptics.selection();
                        setDraftMethod(method.id);
                        setDraftCardId(null);
                      }}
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
                  You pay on Razorpay’s secure screen. eco never stores your card number or CVV.
                </Text>
              </View>
            ) : step === 'review' ? (
              // Figma 973:15477: address, payment method and items, then PLACE ORDER.
              <View>
                {selectedAddress ? (
                  <Touchable accessibilityRole="button" accessibilityLabel="Change address" onPress={() => setStep('details')} activeOpacity={0.7} style={[styles.row, { gap: s(12), paddingLeft: s(18.34), paddingRight: s(13), paddingBottom: s(19.3) }]}>
                    <AddressLines address={selectedAddress} />
                    <KitIcon name="chevron-right" size={s(20)} color={body} />
                  </Touchable>
                ) : null}
                <View style={hairline} />
                <Touchable accessibilityRole="button" accessibilityLabel={`${methodLabel}. Change payment method`} onPress={() => openPayment('review')} activeOpacity={0.7} style={[styles.row, { gap: s(11), minHeight: s(71.6), paddingLeft: s(17.9), paddingRight: s(13) }]}>
                  {payMethod === 'saved' && /master/i.test(chosenCard?.network ?? '') ? (
                    <Image source={require('../../assets/images/payment/mastercard.svg')} style={{ width: s(52.15), height: s(32) }} contentFit="contain" accessible={false} />
                  ) : (
                    <View style={{ width: s(52.15), alignItems: 'center' }}>
                      <Ionicons name={payMethod === 'saved' ? 'card-outline' : PAY_METHODS.find((m) => m.id === payMethod)?.icon ?? 'card-outline'} size={s(26)} color={tokens.editorial.accent} />
                    </View>
                  )}
                  <Text style={[headingFace, styles.flex, { color: ink, fontSize: fs(14), lineHeight: fs(14) * 1.3 }]}>
                    {payMethod === 'saved' && chosenCard ? `${chosenCard.network || 'Card'} ending ••••${chosenCard.last4 || ''}` : methodLabel}
                  </Text>
                  <KitIcon name="chevron-right" size={s(20)} color={body} />
                </Touchable>
                <View style={[hairline, { marginBottom: s(13.9) }]} />
                {renderItems()}
                {/* When they change the total, so the sum below always adds up, and for the expected dates. */}
                {showDelivery || promoCode ? (
                  <View style={{ marginTop: s(16.7) }}>
                    <View style={hairline} />
                    {promoCode ? renderPromo() : null}
                    {showDelivery ? renderDelivery() : null}
                  </View>
                ) : null}
              </View>
            ) : step === 'details' ? (
              // Figma 973:15394: shipping address, shipping method, payment method.
              <View style={{ gap: s(12) }}>
                <Text style={smallLabel}>SHIPPING ADDRESS</Text>
                {selectedAddress ? (
                  <Touchable
                    accessibilityRole="button"
                    accessibilityLabel={`Delivering to ${selectedAddress.fullName}. Change address`}
                    disabled={addresses.length < 2}
                    onPress={() => (activeOrder ? editLocked() : setStep('pick'))}
                    activeOpacity={0.7}
                    style={[styles.row, { gap: s(12), paddingLeft: s(18.34), paddingRight: s(22), marginTop: s(-2.5) }]}
                  >
                    <AddressLines address={selectedAddress} />
                    {addresses.length > 1 ? <KitIcon name="chevron-right" size={s(20)} color={body} /> : null}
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

                <Text style={[smallLabel, { marginTop: s(24) }]}>SHIPPING METHOD</Text>
                <Touchable
                  accessibilityRole="button"
                  accessibilityLabel={`Home delivery, ${shippingIsFree ? 'free' : formatInr(shippingFee)}`}
                  onPress={() => Toast.info('Home delivery is the only shipping method.', 2)}
                  activeOpacity={0.7}
                  style={[styles.row, styles.pill, { backgroundColor: tokens.editorial.chip, minHeight: s(48), paddingLeft: s(20), paddingRight: s(19) }]}
                >
                  <Text style={[pillText, styles.flex, { color: tokens.editorial.label }]}>Home delivery</Text>
                  <Text style={[pillText, { color: tokens.editorial.label, fontSize: fs(14), marginRight: s(26) }]}>{shippingIsFree ? 'FREE' : formatInr(shippingFee)}</Text>
                  <KitIcon name="chevron-down" size={s(20)} color={ink} />
                </Touchable>
                {cart?.delivery ? (
                  <Text style={[headingFace, { color: muted, fontSize: fs(12), lineHeight: fs(12) * 1.4, marginLeft: s(20) }]}>Expected {formatDeliveryDates(cart.delivery)}. This is an estimate.</Text>
                ) : null}

                <Text style={[smallLabel, { marginTop: s(24) }]}>PAYMENT METHOD</Text>
                <Touchable
                  accessibilityRole="button"
                  accessibilityLabel={payMethod ? `Payment method ${methodLabel}. Change` : 'Select payment method'}
                  onPress={() => openPayment('details')}
                  activeOpacity={0.7}
                  style={[styles.row, styles.pill, { backgroundColor: tokens.editorial.chip, minHeight: s(48), paddingLeft: s(20), paddingRight: s(19) }]}
                >
                  <Text style={[pillText, styles.flex, { color: tokens.editorial.label }]}>{payMethod ? methodLabel : 'select payment method'}</Text>
                  <KitIcon name="chevron-down" size={s(20)} color={ink} />
                </Touchable>
              </View>
            ) : (
              // Figma 973:15334: the bag with steppers, the delivery row.
              <>
                {renderItems()}
                <View style={[hairline, { marginTop: s(16.7) }]} />
                <View style={{ paddingTop: s(8), paddingBottom: s(4.5) }}>{renderPromo()}</View>
                <View style={hairline} />
                <View style={{ paddingTop: s(11), paddingBottom: s(4.5) }}>{renderDelivery()}</View>
                <View style={hairline} />
              </>
            )}
          </FormScrollView>

          {showNewAddress || step === 'pick' || step === 'payment' ? null : (
            <View style={[styles.row, { justifyContent: 'space-between', paddingHorizontal: gutter, paddingTop: s(8), paddingBottom: s(23.3) }]}>
              <Text style={[headingFace, { color: body, fontSize: fs(14), lineHeight: fs(14) * (34 / 14), letterSpacing: 3 }]}>{step === 'bag' ? 'EST. TOTAL' : 'TOTAL'}</Text>
              <RollingText style={[headingFace, { color: tokens.editorial.price, fontSize: fs(16), lineHeight: fs(16) * (34 / 16), letterSpacing: 3 }]}>{formatInr(activeOrder?.total ?? (total || '0'))}</RollingText>
            </View>
          )}
        </View>
        )}

        {step === 'card' ? null : showNewAddress ? (
          BlackBar({ icon: 'plus', label: 'ADD NOW', busy: isSavingAddress, a11y: 'Add this address', onPress: handleAddNow })
        ) : step === 'payment' ? (
          BlackBar({
            icon: 'check',
            label: 'USE THIS METHOD',
            a11y: 'Use this payment method',
            onPress: () => { haptics.light(); setPayMethod(draftMethod); setSavedCardId(draftMethod === 'saved' ? draftCardId : null); detailsShownAt.current = Date.now(); setStep(paymentReturnTo.current); },
          })
        ) : step === 'details' ? (
          BlackBar({
            icon: 'bag',
            label: 'CONTINUE',
            disabled: items.length === 0 || (!selectedAddressId && !addressLoadError),
            a11y: 'Continue to review your order',
            onPress: () => {
              if (Date.now() - detailsShownAt.current < 800) return;
              if (!payMethod) { openPayment('review'); return; }
              detailsShownAt.current = Date.now();
              setStep('review');
            },
          })
        ) : step === 'review' ? (
          // The kit has PLACE ORDER one step earlier, but only this bar places the order: eco's stock
          // check, the order and the secure Razorpay payment.
          BlackBar({
            icon: 'bag',
            label: isPaying ? 'PROCESSING' : 'PLACE ORDER',
            busy: isPaying,
            disabled: items.length === 0 || (!selectedAddressId && !addressLoadError),
            a11y: `Place order and pay ${formatInr(activeOrder?.total ?? (total || '0'))} securely`,
            onPress: () => {
              if (Date.now() - detailsShownAt.current < 800) return;
              void handlePayment();
            },
          })
        ) : step === 'bag' ? (
          BlackBar({ icon: 'bag', label: 'CHECKOUT', disabled: items.length === 0, a11y: 'Continue to address and payment', onPress: handleCheckout })
        ) : null}
      </KeyboardAvoidingView>
      )}

      <RazorpayPage ref={razorpayPage} />
      <PaymentSuccess order={success} onViewOrders={() => leaveSuccess('/orders')} onHome={() => leaveSuccess('/')} />
    </View>
  );

  /** A saved address the kit's way: name (18), then the lines and the phone (14/22). */
  function AddressLines({ address, showDefault }: { address: ShippingAddress; showDefault?: boolean }) {
    const line = [headingFace, { color: tokens.editorial.label, fontSize: fs(14), lineHeight: fs(14) * (22 / 14) }];
    return (
      <View style={styles.flex}>
        <Text style={[headingFace, { color: ink, fontSize: fs(18), lineHeight: fs(18) * 1.1 }]}>
          {address.fullName}{showDefault && address.isDefault ? <Text style={[headingFace, { color: muted, fontSize: fs(10), letterSpacing: 1 }]}>{'   DEFAULT'}</Text> : null}
        </Text>
        <Text style={[line, { marginTop: s(4.8) }]}>
          {[address.line1, address.line2].filter(Boolean).join(', ')}
          {'\n'}
          {[address.city, [address.state, address.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
        </Text>
        <Text style={[line, { marginTop: s(2.87) }]}>{address.phone}</Text>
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
        style={[styles.row, styles.pill, { backgroundColor: tokens.editorial.chip, minHeight: s(48), paddingLeft: s(20), paddingRight: s(19) }]}
      >
        <Text style={[pillText, styles.flex, { color: tokens.editorial.label }]}>Add shipping address</Text>
        <KitIcon name="plus" size={s(20)} color={ink} />
      </Touchable>
    );
  }

  /** The kit's full-width black bar at the foot of each checkout step. */
  function BlackBar(props: Omit<React.ComponentProps<typeof KitBlackBar>, 'bottomInset'>) {
    return <KitBlackBar {...props} bottomInset={insets.bottom} />;
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  textButton: { minHeight: 40, justifyContent: 'center' },
  promoTouch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: 999, gap: 8 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 9, height: 9, borderRadius: 4.5 },
});
