import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import { Toast } from '@ant-design/react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useBackTo } from '@/hooks/use-back-to';

import { Diamond, headingFace, SectionTitle, useEditorialLayout, kitBarHeight } from '@/components/home/editorial/primitives';
import { KitHeader } from '@/components/orders/kit-header';
import { FadeImage } from '@/components/ui/fade-image';
import { Reveal, staggerDelay } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { checkoutApi, type OrderDetail } from '@/services/checkout-api';
import { duration, easing, haptics, useAppTheme } from '@/theme';
import { TAX_NOTE } from '@/constants/store-policy';
import { downloadOrderInvoice } from '@/utils/download-order-invoice';
import { deliveryMessage, displayOrderStatus, formatOrderDate, formatOrderMoney, orderPayment, orderShippingLines } from '@/utils/order-display';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const trackingSteps = ['Placed', 'Preparing', 'Shipped', 'Delivered'];

const orderStates: Record<string, { title: string; step: number | null; icon: IconName }> = {
  PENDING: { title: 'Payment pending', step: 0, icon: 'time-outline' },
  CONFIRMED: { title: 'Order confirmed', step: 1, icon: 'checkmark-circle-outline' },
  PAID: { title: 'Order confirmed', step: 1, icon: 'checkmark-circle-outline' },
  PROCESSING: { title: 'Preparing your order', step: 1, icon: 'cube-outline' },
  PACKED: { title: 'Packed for dispatch', step: 1, icon: 'cube-outline' },
  SHIPPED: { title: 'On its way', step: 2, icon: 'airplane-outline' },
  DELIVERED: { title: 'Delivered', step: 3, icon: 'checkmark-circle-outline' },
  CANCELLED: { title: 'Order cancelled', step: null, icon: 'close-circle-outline' },
  RETURNED: { title: 'Order returned', step: null, icon: 'return-down-back-outline' },
};

/** Item photo at checkout's size (the kit's 100 x 133). */
function OrderItemImage({ uri }: { uri?: string | null }) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  const [failed, setFailed] = useState(false);

  return (
    <View style={[styles.photo, { width: s(100), height: s(133), backgroundColor: colors.editorial.band }]}>
      {uri && !failed ? (
        <FadeImage accessible={false} source={{ uri }} style={StyleSheet.absoluteFill} displayWidth={s(100)} onError={() => setFailed(true)} />
      ) : (
        <Ionicons name="bag-handle-outline" size={24} color={colors.editorial.muted} />
      )}
    </View>
  );
}

/** A part of the page under a hairline, with the kit's small tracked heading. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.editorial.rule, paddingTop: s(18), paddingBottom: s(20) }}>
      <Text accessibilityRole="header" style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12), letterSpacing: fs(12) * 0.2, marginBottom: s(12) }]}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  return (
    <View style={[styles.detailRow, { marginBottom: s(8) }]}>
      <Text style={[headingFace, styles.flex, { color: colors.editorial.body, fontSize: fs(14) }]}>{label}</Text>
      <Text selectable style={[headingFace, styles.detailValue, { color: colors.editorial.ink, fontSize: fs(14) }]}>{value}</Text>
    </View>
  );
}

/** Placed to Delivered as the kit's diamonds on a hairline. */
function OrderProgress({ activeStep }: { activeStep: number }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, muted, rule, page, accent } = colors.editorial;
  // The rail fills to the current step once the page is in, and the current step breathes
  // softly while the order is still on its way. Both hold still under Reduce Motion.
  const live = activeStep < trackingSteps.length - 1;
  const fill = useSharedValue(0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    fill.value = withDelay(duration.normal, withTiming(1, { duration: duration.slower + 200, easing: easing.standard, reduceMotion: ReduceMotion.System }));
    if (live) {
      pulse.value = withDelay(
        duration.slower,
        withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false, undefined, ReduceMotion.System),
      );
    }
  }, [fill, pulse, live, activeStep]);
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: 0.35 * (1 - pulse.value),
    transform: [{ rotate: '45deg' }, { scale: 1 + 1.2 * pulse.value }],
  }));

  return (
    <View style={[styles.tracking, { marginTop: s(20) }]} accessible accessibilityLabel={`Order progress, ${trackingSteps[activeStep]}, step ${activeStep + 1} of 4`}>
      <View style={[styles.trackingRail, { backgroundColor: rule }]}>
        <Animated.View style={[styles.completedRail, { width: `${(activeStep / (trackingSteps.length - 1)) * 100}%`, backgroundColor: accent }, fillStyle]} />
      </View>
      {trackingSteps.map((label, index) => (
        <View key={label} style={styles.trackingStep}>
          <View style={[styles.stepMark, { backgroundColor: page }]}>
            {index === activeStep && live ? (
              <Animated.View pointerEvents="none" style={[styles.stepPulse, { backgroundColor: accent }, pulseStyle]} />
            ) : null}
            <Diamond size={10} color={index <= activeStep ? accent : muted} filled={index <= activeStep} />
          </View>
          <Text maxFontSizeMultiplier={1.3} style={[headingFace, { color: index <= activeStep ? ink : muted, fontSize: fs(11), textAlign: 'center' }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Placeholder laid out like the real page, so nothing jumps when it loads. */
function OrderDetailSkeleton() {
  const { s, gutter } = useEditorialLayout();
  return (
    <Skeleton label="Loading order details" style={{ paddingHorizontal: gutter, paddingTop: s(24), gap: s(14) }}>
      <View style={[styles.center, { gap: s(12) }]}>
        <Bone width="58%" height={20} />
        <Bone width="44%" height={12} />
        <Bone width="50%" height={18} />
      </View>
      <View style={[styles.row, { marginVertical: s(14) }]}>
        {trackingSteps.map((label) => (
          <View key={label} style={styles.trackingStep}>
            <Bone width={10} height={10} />
            <Bone width={44} height={10} />
          </View>
        ))}
      </View>
      <View style={[styles.row, { gap: s(12) }]}>
        <Bone width={s(100)} height={s(133)} radius={0} />
        <View style={[styles.flex, { gap: s(10), paddingTop: s(6) }]}>
          <Bone width="80%" height={14} />
          <Bone width="48%" height={12} />
          <Bone width="32%" height={14} />
        </View>
      </View>
      {[0, 1, 2, 3].map((row) => (
        <View key={row} style={styles.detailRow}>
          <Bone width="30%" height={14} />
          <Bone width="22%" height={14} />
        </View>
      ))}
    </Skeleton>
  );
}

export default function OrderDetailScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const id = Array.isArray(orderId) ? orderId[0] : orderId;
  return <OrderDetailContent key={id} orderId={id} />;
}

function OrderDetailContent({ orderId }: { orderId?: string }) {
  /** The list it was opened from, so back returns to that list. */
  const { show } = useLocalSearchParams<{ show?: string }>();
  const goBack = useBackTo({ pathname: '/orders', params: show ? { show } : {} });
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  const { page, ink, body, muted, accent, price, button, onButton } = colors.editorial;
  const invoiceLock = useRef(false);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [isPreparing, setIsPreparing] = useState(false);
  const payment = order ? orderPayment(order) : null;
  const downloadLabel = payment?.hasInvoice ? 'Download invoice PDF' : 'Download order summary';

  useEffect(() => {
    if (!orderId) {
      setError('This order link is invalid.');
      return;
    }
    let active = true;
    checkoutApi.getOrder(orderId).then(
      ({ data }) => {
        if (active) setOrder(data);
      },
      (loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load this order.');
      },
    );
    return () => { active = false; };
  }, [orderId, attempt]);

  /** Makes the PDF and saves it: straight to Downloads on Android, the system save sheet on iOS. */
  async function downloadInvoice() {
    if (!order || invoiceLock.current) return;
    invoiceLock.current = true;
    setIsPreparing(true);
    haptics.light();
    const name = payment?.hasInvoice ? 'Invoice' : 'Order summary';
    try {
      const result = await downloadOrderInvoice(order);
      if (result === 'downloads' || result === 'saved') {
        haptics.success();
        Toast.success(result === 'downloads' ? `${name} saved to Downloads` : `${name} saved`, 2.5);
      }
    } catch (downloadError: unknown) {
      haptics.error();
      Toast.fail(downloadError instanceof Error ? downloadError.message : 'Could not download the PDF.', 3);
    } finally {
      invoiceLock.current = false;
      setIsPreparing(false);
    }
  }

  const state = order ? orderStates[order.status] ?? {
    title: displayOrderStatus(order.status),
    step: null,
    icon: 'receipt-outline' as const,
  } : null;
  const money = (value: string) => formatOrderMoney(value, order?.currency ?? 'INR');
  const small = [headingFace, { color: body, fontSize: fs(12), lineHeight: fs(12) * 1.6 }];

  return (
    <View style={[styles.flex, { backgroundColor: page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KitHeader backLabel="Back to orders" onBack={goBack} />

      {error ? (
        <View style={[styles.flex, styles.center, { padding: gutter, gap: s(12) }]}>
          <Ionicons name="alert-circle-outline" size={28} color={ink} />
          <Text accessibilityRole="header" style={[headingFace, { color: ink, fontSize: fs(18), textAlign: 'center' }]}>Order unavailable</Text>
          <Text style={[headingFace, { color: body, fontSize: fs(14), textAlign: 'center' }]}>{error}</Text>
          {orderId ? (
            <Touchable accessibilityRole="button" onPress={() => { setError(''); setAttempt(attempt + 1); }} style={[styles.center, { backgroundColor: button, minHeight: 48, paddingHorizontal: s(28), marginTop: s(8) }]}>
              <Text style={[headingFace, { color: onButton, fontSize: fs(14), letterSpacing: 2 }]}>TRY AGAIN</Text>
            </Touchable>
          ) : null}
        </View>
      ) : order && state && payment ? (
        <>
          <ScrollView style={styles.flex} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: s(14), paddingBottom: s(8) }}>
            <View style={[styles.column, { maxWidth: width, paddingHorizontal: gutter }]}>
              <Reveal>
                <SectionTitle>Order details</SectionTitle>
                <View style={[styles.center, { marginTop: s(16), marginBottom: s(24) }]}>
                  <Ionicons name={state.icon} size={s(30)} color={accent} />
                  <Text accessibilityRole="header" style={[headingFace, { color: ink, fontSize: fs(18), textAlign: 'center', marginTop: s(8) }]}>{state.title}</Text>
                  <Text selectable style={[small, { textAlign: 'center', marginTop: s(4) }]}>{order.orderNumber}</Text>
                  <Text style={[small, { color: muted, textAlign: 'center' }]}>Placed {formatOrderDate(order.placedAt)}</Text>
                  {order.delivery ? (
                    <View style={{ marginTop: s(12) }}>
                      <Text style={[headingFace, { color: ink, fontSize: fs(15), textAlign: 'center' }]}>{deliveryMessage(order.delivery)}</Text>
                      {order.delivery.late ? null : <Text style={[small, { color: muted, textAlign: 'center' }]}>These dates are an estimate and can change.</Text>}
                    </View>
                  ) : null}
                  {state.step !== null ? <OrderProgress activeStep={state.step} /> : null}
                </View>
              </Reveal>

              <Reveal delay={staggerDelay(1, 50)}>
                <Section title="Items">
                  {order.items.length === 0 ? <Text style={small}>Item details are unavailable.</Text> : null}
                  {order.items.map((item, index) => (
                    <View key={item.id} style={[styles.row, { gap: s(12), marginTop: index > 0 ? s(16) : 0 }]}>
                      <OrderItemImage uri={item.imageUrl} />
                      <View style={[styles.flex, { paddingTop: s(6) }]}>
                        <Text style={[headingFace, { color: ink, fontSize: fs(14), lineHeight: fs(14) * 1.45 }]}>{item.productName}</Text>
                        {item.variantTitle ? <Text style={[small, { marginTop: s(2) }]}>{item.variantTitle}</Text> : null}
                        {item.sku ? <Text style={[small, { color: muted }]}>SKU {item.sku}</Text> : null}
                        <Text style={small}>
                          Qty {item.quantity}
                          {item.quantity > 1 && item.unitPrice ? ` · ${money(item.unitPrice)} each` : ''}
                        </Text>
                        <Text style={[headingFace, { color: price, fontSize: fs(15), marginTop: s(6) }]}>{money(item.lineTotal)}</Text>
                      </View>
                    </View>
                  ))}
                </Section>
              </Reveal>

              <Reveal delay={staggerDelay(2, 50)}>
                <Section title="Summary">
                  <DetailRow label="Subtotal" value={money(order.subtotal)} />
                  {Number(order.discount) > 0 ? (
                    <DetailRow label={order.couponCode ? `Discount · ${order.couponCode}` : 'Discount'} value={`−${money(order.discount)}`} />
                  ) : null}
                  <DetailRow label="Shipping" value={Number(order.shippingFee) === 0 ? 'Free' : money(order.shippingFee)} />
                  {Number(order.tax) > 0 ? <DetailRow label="Tax" value={money(order.tax)} /> : null}
                  <View style={[styles.detailRow, { marginTop: s(8) }]}>
                    <Text style={[headingFace, styles.flex, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.15 }]}>{payment.paid ? 'TOTAL PAID' : 'ORDER TOTAL'}</Text>
                    <Text style={[headingFace, { color: price, fontSize: fs(16), letterSpacing: 1 }]}>{money(order.total)}</Text>
                  </View>
                  {order.includedTax && Number(order.includedTax) > 0 ? (
                    <Text style={[small, { color: muted }]}>{`${TAX_NOTE} (GST ${money(order.includedTax)})`}</Text>
                  ) : null}
                </Section>
              </Reveal>

              <Reveal delay={staggerDelay(3, 50)}>
                <Section title="Shipping address">
                  <Text style={[headingFace, { color: ink, fontSize: fs(15) }]}>{order.shippingName}</Text>
                  <Text style={[small, { marginTop: s(4) }]}>{orderShippingLines(order).join('\n')}</Text>
                  {order.shippingPhone ? <Text style={small}>{order.shippingPhone}</Text> : null}
                  {order.user?.email ? <Text style={small}>{order.user.email}</Text> : null}
                </Section>
              </Reveal>

              <Reveal delay={staggerDelay(4, 50)}>
                <Section title="Payment">
                  {payment.provider ? <DetailRow label="Provider" value={payment.provider} /> : null}
                  <DetailRow label="Status" value={payment.status ? displayOrderStatus(payment.status) : 'Unavailable'} />
                  {payment.reference ? <DetailRow label="Payment ID" value={payment.reference} /> : null}
                </Section>
              </Reveal>
            </View>
          </ScrollView>

          {/* The kit's black bar. It sits on the tab bar, which already clears the home indicator. */}
          <Touchable
            accessibilityRole="button"
            accessibilityLabel={isPreparing ? 'Preparing PDF' : downloadLabel}
            accessibilityState={{ disabled: isPreparing, busy: isPreparing }}
            disabled={isPreparing}
            activeOpacity={0.85}
            onPress={downloadInvoice}
            style={[styles.bar, { backgroundColor: button, minHeight: kitBarHeight(s), gap: s(12), paddingHorizontal: gutter }]}
          >
            <Ionicons name="download-outline" size={20} color={onButton} />
            <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3} style={[headingFace, { color: onButton, fontSize: fs(15), letterSpacing: fs(15) * 0.15, flexShrink: 1 }]}>
              {isPreparing ? 'PREPARING' : payment.hasInvoice ? 'DOWNLOAD INVOICE' : 'DOWNLOAD SUMMARY'}
            </Text>
          </Touchable>
        </>
      ) : (
        <View style={[styles.column, { maxWidth: width }]}><OrderDetailSkeleton /></View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  column: { width: '100%', alignSelf: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  photo: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  detailValue: { flexShrink: 1, maxWidth: '66%', textAlign: 'right' },
  tracking: { flexDirection: 'row', alignSelf: 'stretch' },
  trackingRail: { height: 1, position: 'absolute', top: 11, left: '12.5%', right: '12.5%' },
  completedRail: { height: '100%', transformOrigin: 'left' },
  trackingStep: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  stepMark: { width: 24, height: 22, alignItems: 'center', justifyContent: 'center' },
  stepPulse: { position: 'absolute', width: 10, height: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
