import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Card, Toast } from '@ant-design/react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { ScreenHeader } from '@/components/screen-header';
import { Button } from '@/components/ui/button';
import { FadeImage } from '@/components/ui/fade-image';
import { Reveal, staggerDelay } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { duration, easing, font, haptics, typography, useAppTheme } from '@/theme';
import { checkoutApi, type OrderDetail } from '@/services/checkout-api';
import { InvoicePrintSheet, type PrintStage } from '@/components/orders/invoice-print-sheet';
import {
  deliverOrderInvoice,
  discardPreparedInvoice,
  prepareOrderInvoice,
  type PreparedInvoice,
} from '@/utils/download-order-invoice';
import { displayOrderStatus, formatOrderDate, formatOrderMoney, orderPayment, orderShippingLines } from '@/utils/order-display';

type StorefrontTheme = ReturnType<typeof useStorefrontTheme>;
type IconName = React.ComponentProps<typeof Ionicons>['name'];

const trackingSteps = ['Placed', 'Preparing', 'Shipped', 'Delivered'];

/** How long "Invoice ready" shows before the share sheet / folder picker opens. */
const INVOICE_READY_HOLD_MS = 650;
/** How long "Saved to your device" shows (Android) before the sheet closes. */
const INVOICE_SAVED_HOLD_MS = 1000;
const INVOICE_SHEET_FADE_MS = 280;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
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

function OrderItemImage({ item, ui }: { item: OrderDetail['items'][number]; ui: StorefrontTheme }) {
  const [remoteFailed, setRemoteFailed] = useState(false);

  return (
    <View style={[styles.thumbnail, { backgroundColor: ui.fill_tap, borderRadius: ui.radius_sm }]}>
      {item.imageUrl && !remoteFailed ? (
        <FadeImage accessible={false} source={{ uri: item.imageUrl }} style={styles.productImage} displayWidth={66} onError={() => setRemoteFailed(true)} />
      ) : (
        <Ionicons name="cube-outline" size={21} color={ui.color_text_caption} />
      )}
    </View>
  );
}

function DetailCard({ title, icon, ui, children }: {
  title: string;
  icon: IconName;
  ui: StorefrontTheme;
  children: ReactNode;
}) {
  return (
    <Card style={{
      backgroundColor: ui.fill_base,
      borderColor: ui.border_color_base,
      borderRadius: ui.radius_md,
    }}>
      <View style={styles.cardBody}>
        <View style={styles.cardHeader}>
          <View style={[styles.sectionIcon, { backgroundColor: ui.fill_tap, borderRadius: ui.radius_sm }]}>
            <Ionicons name={icon} size={18} color={ui.color_text_base} />
          </View>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: ui.color_text_base }]}>{title}</Text>
        </View>
        {children}
      </View>
    </Card>
  );
}

function DetailRow({ label, value, ui, emphasized = false }: {
  label: string;
  value: string;
  ui: StorefrontTheme;
  emphasized?: boolean;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={[
        styles.detailLabel,
        { color: emphasized ? ui.color_text_base : ui.color_text_caption },
        emphasized && styles.emphasized,
      ]}>{label}</Text>
      <Text style={[
        styles.detailValue,
        { color: ui.color_text_base },
        emphasized && styles.emphasized,
      ]}>{value}</Text>
    </View>
  );
}

function OrderProgress({ activeStep, ui, trackColor, surface }: {
  activeStep: number;
  ui: StorefrontTheme;
  trackColor: string;
  surface: string;
}) {
  // The rail fills to the current step once the card is in, and the current step breathes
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
    transform: [{ scale: 1 + 0.9 * pulse.value }],
  }));

  return (
    <View style={styles.tracking} accessible accessibilityLabel={`Order progress, ${trackingSteps[activeStep]}, step ${activeStep + 1} of 4`}>
      <View style={[styles.trackingRail, { backgroundColor: trackColor }]}>
        <Animated.View style={[styles.completedRail, {
          width: `${(activeStep / (trackingSteps.length - 1)) * 100}%`,
          backgroundColor: ui.brand_primary,
        }, fillStyle]} />
      </View>
      {trackingSteps.map((label, index) => {
        const complete = index < activeStep;
        const active = index === activeStep;
        return (
          <View key={label} style={styles.trackingStep}>
            <View style={[styles.stepDot, {
              backgroundColor: complete || active ? ui.brand_primary : surface,
              borderColor: complete || active ? ui.brand_primary : trackColor,
            }]}>
              {active && live && (
                <Animated.View pointerEvents="none" style={[styles.stepPulse, { backgroundColor: ui.brand_primary }, pulseStyle]} />
              )}
              {complete && <Ionicons name="checkmark" size={12} color={ui.color_text_base_inverse} />}
              {active && <View style={[styles.currentDot, { backgroundColor: ui.color_text_base_inverse }]} />}
            </View>
            <Text style={[
              styles.stepLabel,
              { color: index <= activeStep ? ui.color_text_base : ui.color_text_caption },
              active && styles.currentLabel,
            ]}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Placeholder for an order: the status hero with its four tracking steps, then the items
 * and summary cards, laid out like the real page so nothing jumps when it loads.
 */
function OrderDetailSkeleton({ ui }: { ui: StorefrontTheme }) {
  const card = {
    borderWidth: 1,
    backgroundColor: ui.fill_base,
    borderColor: ui.border_color_base,
    borderRadius: ui.radius_md,
  };

  return (
    <Skeleton label="Loading order details" style={styles.content}>
      <View style={[styles.hero, card, { borderRadius: ui.radius_lg }]}>
        <View style={styles.heroHeading}>
          <View style={[styles.heroCopy, styles.boneStack]}>
            <Bone width="62%" height={28} />
            <Bone width="46%" height={12} />
            <Bone width="34%" height={12} />
          </View>
          <Bone width={46} height={46} round />
        </View>
        <View style={styles.tracking}>
          {trackingSteps.map((label) => (
            <View key={label} style={styles.trackingStep}>
              <Bone width={22} height={22} round />
              <Bone width={44} height={10} />
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.cardBody, card]}>
        <View style={styles.cardHeader}>
          <Bone width={34} height={34} radius={ui.radius_sm} />
          <Bone width="48%" height={16} />
        </View>
        <View style={[styles.itemRow, { borderTopColor: ui.border_color_base }]}>
          <Bone width={66} height={77} radius={ui.radius_sm} />
          <View style={[styles.itemCopy, styles.boneStack]}>
            <Bone width="70%" height={16} />
            <Bone width="44%" height={12} />
            <Bone width="30%" height={12} />
          </View>
        </View>
      </View>

      <View style={[styles.cardBody, card]}>
        <View style={styles.cardHeader}>
          <Bone width={34} height={34} radius={ui.radius_sm} />
          <Bone width="40%" height={16} />
        </View>
        {[0, 1, 2, 3].map((row) => (
          <View key={row} style={styles.detailRow}>
            <Bone width="30%" height={14} />
            <Bone width="22%" height={row === 3 ? 18 : 14} />
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

export default function OrderDetailScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const id = Array.isArray(orderId) ? orderId[0] : orderId;
  return <OrderDetailContent key={id} orderId={id} />;
}

function OrderDetailContent({ orderId }: { orderId?: string }) {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const ui = useStorefrontTheme();
  const invoiceLock = useRef(false);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [isPreparing, setIsPreparing] = useState(false);
  const [printStage, setPrintStage] = useState<PrintStage | null>(null);
  const markPrinted = useRef<() => void>(() => {});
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

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/orders');
  }

  /**
   * The bill prints on screen while the PDF renders behind it; once both are done the
   * shopper sees "Invoice ready", then the share sheet (iOS) or folder picker (Android).
   */
  async function downloadInvoice() {
    if (!order || invoiceLock.current) return;
    invoiceLock.current = true;
    setIsPreparing(true);
    haptics.light();
    const printed = new Promise<void>((resolve) => {
      markPrinted.current = resolve;
    });
    setPrintStage('printing');

    let pending: PreparedInvoice | undefined;
    try {
      const [file] = await Promise.all([prepareOrderInvoice(order), printed]);
      pending = file;
      haptics.success();
      setPrintStage('ready');
      await pause(INVOICE_READY_HOLD_MS);

      pending = undefined; // delivery removes the file itself
      const result = await deliverOrderInvoice(file);
      if (result === 'saved') {
        setPrintStage('saved');
        await pause(INVOICE_SAVED_HOLD_MS);
      }
      setPrintStage(null);
    } catch (downloadError: unknown) {
      setPrintStage(null);
      haptics.error();
      await pause(INVOICE_SHEET_FADE_MS); // let the sheet fade so the message isn't hidden behind it
      Toast.fail(downloadError instanceof Error ? downloadError.message : 'Could not download the PDF.', 3);
    } finally {
      if (pending) void discardPreparedInvoice(pending);
      invoiceLock.current = false;
      setIsPreparing(false);
    }
  }

  const state = order ? orderStates[order.status] ?? {
    title: displayOrderStatus(order.status),
    step: null,
    icon: 'receipt-outline' as const,
  } : null;
  const heroSurface = colors.surface.sand;
  const trackColor = colors.border.strong;
  const money = (value: string) => formatOrderMoney(value, order?.currency ?? 'INR');

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: colors.background.canvas }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.page}>
          <ScreenHeader
            title="Order details"
            leading={(
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to orders"
                onPress={goBack}
                style={({ pressed }) => [styles.backButton, { backgroundColor: pressed ? ui.fill_tap : 'transparent' }]}
              >
                <Ionicons name="arrow-back" size={21} color={ui.color_text_base} />
              </Pressable>
            )}
          />

          {error ? (
            <View style={styles.centerState}>
              <Ionicons name="alert-circle-outline" size={26} color={ui.color_text_base} />
              <Text style={[styles.sectionTitle, { color: ui.color_text_base }]}>Order unavailable</Text>
              <Text style={[styles.stateMessage, { color: ui.color_text_caption }]}>{error}</Text>
              {orderId && (
                <Button title="Try again" size="md" onPress={() => { setError(''); setAttempt(attempt + 1); }} style={styles.retryButton} />
              )}
            </View>
          ) : order && state && payment ? (
            <>
              <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                style={styles.scroll}
              >
                <Reveal>
                <View style={[styles.hero, { backgroundColor: heroSurface, borderRadius: ui.radius_lg }]}>
                  <View style={styles.heroHeading}>
                    <View style={styles.heroCopy}>
                      <Text accessibilityRole="header" style={[styles.heroTitle, { color: ui.color_text_base }]}>
                        {state.title}
                      </Text>
                      <Text style={[styles.orderReference, { color: ui.color_text_caption }]}>{order.orderNumber}</Text>
                      <Text style={[styles.meta, { color: ui.color_text_caption }]}>Placed {formatOrderDate(order.placedAt)}</Text>
                    </View>
                    <View style={[styles.heroIcon, { backgroundColor: ui.fill_base }]}>
                      <Ionicons name={state.icon} size={27} color={ui.brand_primary} />
                    </View>
                  </View>
                  {state.step !== null && (
                    <OrderProgress activeStep={state.step} ui={ui} trackColor={trackColor} surface={heroSurface} />
                  )}
                </View>
                </Reveal>

                <Reveal delay={staggerDelay(1, 50)}>
                <DetailCard title="Items in your order" icon="bag-handle-outline" ui={ui}>
                  {order.items.length === 0 && (
                    <Text style={[styles.meta, { color: ui.color_text_caption }]}>Item details are unavailable.</Text>
                  )}
                  {order.items.map((item) => (
                    <View key={item.id} style={[styles.itemRow, { borderTopColor: ui.border_color_base }]}>
                      <OrderItemImage item={item} ui={ui} />
                      <View style={styles.itemCopy}>
                        <Text style={[styles.itemName, { color: ui.color_text_base }]}>{item.productName}</Text>
                        {!!item.variantTitle && <Text style={[styles.meta, { color: ui.color_text_caption }]}>{item.variantTitle}</Text>}
                        {!!item.sku && <Text style={[styles.meta, { color: ui.color_text_caption }]}>SKU {item.sku}</Text>}
                        <View style={styles.itemPriceRow}>
                          <Text style={[styles.meta, { color: ui.color_text_caption }]}>
                            Qty {item.quantity}
                            {item.quantity > 1 && item.unitPrice ? ` · ${money(item.unitPrice)} each` : ''}
                          </Text>
                          <Text style={[styles.itemPrice, { color: ui.color_text_base }]}>{money(item.lineTotal)}</Text>
                        </View>
                      </View>
                    </View>
                  ))}
                </DetailCard>
                </Reveal>

                <Reveal delay={staggerDelay(2, 50)}>
                <DetailCard title="Order summary" icon="receipt-outline" ui={ui}>
                  <DetailRow label="Subtotal" value={money(order.subtotal)} ui={ui} />
                  {Number(order.discount) > 0 && (
                    <DetailRow label={order.couponCode ? `Discount · ${order.couponCode}` : 'Discount'} value={`−${money(order.discount)}`} ui={ui} />
                  )}
                  <DetailRow label="Shipping" value={Number(order.shippingFee) === 0 ? 'Free' : money(order.shippingFee)} ui={ui} />
                  <DetailRow label="Tax" value={money(order.tax)} ui={ui} />
                  <View style={[styles.divider, { backgroundColor: ui.border_color_base }]} />
                  <DetailRow label={payment.paid ? 'Total paid' : 'Order total'} value={money(order.total)} ui={ui} emphasized />
                </DetailCard>
                </Reveal>

                <Reveal delay={staggerDelay(3, 50)}>
                <DetailCard title="Shipping address" icon="location-outline" ui={ui}>
                  <Text style={[styles.itemName, { color: ui.color_text_base }]}>{order.shippingName}</Text>
                  <Text style={[styles.address, { color: ui.color_text_caption }]}>{orderShippingLines(order).join('\n')}</Text>
                  {!!order.shippingPhone && <Text style={[styles.meta, { color: ui.color_text_caption }]}>{order.shippingPhone}</Text>}
                  {!!order.user?.email && <Text style={[styles.meta, { color: ui.color_text_caption }]}>{order.user.email}</Text>}
                </DetailCard>
                </Reveal>

                <Reveal delay={staggerDelay(4, 50)}>
                <DetailCard title="Payment details" icon="card-outline" ui={ui}>
                  {payment.provider && <DetailRow label="Provider" value={payment.provider} ui={ui} />}
                  <DetailRow label="Status" value={payment.status ? displayOrderStatus(payment.status) : 'Unavailable'} ui={ui} />
                  {payment.reference && <DetailRow label="Reference" value={payment.reference} ui={ui} />}
                </DetailCard>
                </Reveal>
              </ScrollView>

              {/* Sits on the tab bar, which already clears the home indicator. */}
              <View style={[styles.footer, {
                backgroundColor: ui.fill_base,
                borderTopColor: ui.border_color_base,
              }]}>
                <Button
                  title={downloadLabel}
                  icon="download-outline"
                  loading={isPreparing}
                  accessibilityLabel={isPreparing ? 'Preparing PDF' : downloadLabel}
                  onPress={downloadInvoice}
                  fullWidth
                />
              </View>
            </>
          ) : (
            <OrderDetailSkeleton ui={ui} />
          )}
          <InvoicePrintSheet order={order} stage={printStage} onPrinted={() => markPrinted.current()} />
        </View>
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, gap: 14 },
  backButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  boneStack: { gap: 6 },
  stateMessage: { textAlign: 'center', ...typography.body },
  retryButton: { alignSelf: 'center', minWidth: 132 },
  hero: { padding: 18, gap: 20 },
  heroHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  heroCopy: { flex: 1, minWidth: 0, gap: 4 },
  heroTitle: { ...typography.display },
  orderReference: { ...typography.labelSmall, ...font('semibold') },
  heroIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  tracking: { flexDirection: 'row', position: 'relative' },
  trackingRail: { height: 2, position: 'absolute', top: 10, left: '12.5%', right: '12.5%' },
  completedRail: { height: '100%', transformOrigin: 'left' },
  stepPulse: { position: 'absolute', top: -1, left: -1, right: -1, bottom: -1, borderRadius: 12 },
  trackingStep: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  currentDot: { width: 6, height: 6, borderRadius: 3 },
  stepLabel: { ...typography.micro, textAlign: 'center' },
  currentLabel: { ...font('bold') },
  cardBody: { padding: 15, gap: 10 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 3 },
  sectionIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { flexShrink: 1, ...typography.titleSmall },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  thumbnail: { width: 66, aspectRatio: 0.86, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  productImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  itemCopy: { flex: 1, minWidth: 0, gap: 2 },
  itemName: { ...typography.labelLarge },
  meta: { ...typography.caption },
  itemPriceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6, marginTop: 2 },
  itemPrice: { ...typography.priceSmall },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  detailLabel: { flex: 1, ...typography.body },
  detailValue: { flexShrink: 1, maxWidth: '66%', ...typography.label, ...font('semibold'), textAlign: 'right' },
  emphasized: { ...typography.title },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  address: { ...typography.body },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingVertical: 12 },
});
