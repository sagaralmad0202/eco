import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Button, Card, Toast } from '@ant-design/react-native';
import { ThemeProvider as AntThemeProvider } from '@ant-design/react-native/lib/style';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { ScreenHeader } from '@/components/screen-header';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { useTheme } from '@/hooks/use-theme';
import { checkoutApi, type OrderDetail } from '@/services/checkout-api';
import { downloadOrderInvoice } from '@/utils/download-order-invoice';
import { displayOrderStatus, formatOrderDate, formatOrderMoney, orderPayment, orderShippingLines } from '@/utils/order-display';

type StorefrontTheme = ReturnType<typeof useStorefrontTheme>;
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

function OrderItemImage({ item, ui }: { item: OrderDetail['items'][number]; ui: StorefrontTheme }) {
  const [remoteFailed, setRemoteFailed] = useState(false);

  return (
    <View style={[styles.thumbnail, { backgroundColor: ui.fill_tap, borderRadius: ui.radius_sm }]}>
      {item.imageUrl && !remoteFailed ? (
        <Image accessible={false} source={{ uri: item.imageUrl }} style={styles.productImage} onError={() => setRemoteFailed(true)} />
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
  return (
    <View style={styles.tracking} accessible accessibilityLabel={`Order progress, ${trackingSteps[activeStep]}, step ${activeStep + 1} of 4`}>
      <View style={[styles.trackingRail, { backgroundColor: trackColor }]}>
        <View style={[styles.completedRail, {
          width: `${(activeStep / (trackingSteps.length - 1)) * 100}%`,
          backgroundColor: ui.brand_primary,
        }]} />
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

export default function OrderDetailScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const id = Array.isArray(orderId) ? orderId[0] : orderId;
  return <OrderDetailContent key={id} orderId={id} />;
}

function OrderDetailContent({ orderId }: { orderId?: string }) {
  const router = useRouter();
  const theme = useTheme();
  const ui = useStorefrontTheme();
  const { fontScale } = useWindowDimensions();
  const isLight = theme.background === '#F8F7F4';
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

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/orders');
  }

  async function downloadInvoice() {
    if (!order || invoiceLock.current) return;
    invoiceLock.current = true;
    setIsPreparing(true);
    try {
      const result = await downloadOrderInvoice(order);
      if (result === 'saved') Toast.success('PDF saved', 2);
    } catch (downloadError: unknown) {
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
  const heroSurface = isLight ? '#F7F0EA' : '#2C2520';
  const trackColor = isLight ? '#D9D1C8' : '#60544C';
  const money = (value: string) => formatOrderMoney(value, order?.currency ?? 'INR');

  return (
    <AntThemeProvider value={ui}>
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <StatusBar style={isLight ? 'dark' : 'light'} />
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
                <Button type="primary" onPress={() => { setError(''); setAttempt(attempt + 1); }} style={styles.retryButton}>
                  Try again
                </Button>
              )}
            </View>
          ) : order && state && payment ? (
            <>
              <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                style={styles.scroll}
              >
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

                <DetailCard title="Shipping address" icon="location-outline" ui={ui}>
                  <Text style={[styles.itemName, { color: ui.color_text_base }]}>{order.shippingName}</Text>
                  <Text style={[styles.address, { color: ui.color_text_caption }]}>{orderShippingLines(order).join('\n')}</Text>
                  {!!order.shippingPhone && <Text style={[styles.meta, { color: ui.color_text_caption }]}>{order.shippingPhone}</Text>}
                  {!!order.user?.email && <Text style={[styles.meta, { color: ui.color_text_caption }]}>{order.user.email}</Text>}
                </DetailCard>

                <DetailCard title="Payment details" icon="card-outline" ui={ui}>
                  {payment.provider && <DetailRow label="Provider" value={payment.provider} ui={ui} />}
                  <DetailRow label="Status" value={payment.status ? displayOrderStatus(payment.status) : 'Unavailable'} ui={ui} />
                  {payment.reference && <DetailRow label="Reference" value={payment.reference} ui={ui} />}
                </DetailCard>
              </ScrollView>

              <SafeAreaView edges={{ bottom: 'maximum' }} style={[styles.footer, {
                backgroundColor: ui.fill_base,
                borderTopColor: ui.border_color_base,
              }]}>
                <Button
                  type="primary"
                  loading={isPreparing}
                  disabled={isPreparing}
                  accessibilityLabel={isPreparing ? 'Preparing PDF' : downloadLabel}
                  onPress={downloadInvoice}
                  style={{ ...styles.downloadButton, height: Math.max(52, 44 * fontScale) }}
                  styles={{ largeRawText: styles.downloadLabel }}
                >
                  {isPreparing ? 'Preparing PDF…' : downloadLabel}
                </Button>
              </SafeAreaView>
            </>
          ) : (
            <View style={styles.centerState}>
              <ActivityIndicator text="Loading order details…" color={ui.color_text_base} />
            </View>
          )}
        </View>
      </SafeAreaView>
    </AntThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, gap: 14 },
  backButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  stateMessage: { textAlign: 'center', fontSize: 14, lineHeight: 20 },
  retryButton: { minWidth: 132, borderRadius: 999 },
  hero: { padding: 18, gap: 20 },
  heroHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  heroCopy: { flex: 1, minWidth: 0, gap: 4 },
  heroTitle: { fontSize: 28, lineHeight: 33, letterSpacing: -0.9, fontWeight: '700' },
  orderReference: { fontSize: 12, lineHeight: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  heroIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  tracking: { flexDirection: 'row', position: 'relative' },
  trackingRail: { height: 2, position: 'absolute', top: 10, left: '12.5%', right: '12.5%' },
  completedRail: { height: '100%' },
  trackingStep: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  currentDot: { width: 6, height: 6, borderRadius: 3 },
  stepLabel: { fontSize: 11, lineHeight: 15, textAlign: 'center' },
  currentLabel: { fontWeight: '700' },
  cardBody: { padding: 15, gap: 10 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 3 },
  sectionIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { flexShrink: 1, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  thumbnail: { width: 66, aspectRatio: 0.86, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  productImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  itemCopy: { flex: 1, minWidth: 0, gap: 2 },
  itemName: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  meta: { fontSize: 12, lineHeight: 18 },
  itemPriceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6, marginTop: 2 },
  itemPrice: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  detailLabel: { flex: 1, fontSize: 14, lineHeight: 20 },
  detailValue: { flexShrink: 1, maxWidth: '66%', fontSize: 14, lineHeight: 20, textAlign: 'right', fontWeight: '600', fontVariant: ['tabular-nums'] },
  emphasized: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  address: { fontSize: 14, lineHeight: 20 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  downloadButton: { borderRadius: 999, overflow: 'hidden' },
  downloadLabel: { fontWeight: '700', flexShrink: 1, textAlign: 'center' },
});
