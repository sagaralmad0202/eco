import React, { useCallback, useContext, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator as AntActivityIndicator,
  Badge as AntBadge,
  Button as AntButton,
  Card as AntCard,
} from '@ant-design/react-native';
import { ThemeContext as AntThemeContext, ThemeProvider as AntThemeProvider } from '@ant-design/react-native/lib/style';

import { ScreenHeader } from '@/components/screen-header';
import { useTheme } from '@/hooks/use-theme';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { checkoutApi, OrderHistoryItem } from '@/services/checkout-api';
import { formatInr } from '@/utils/currency';

// Card.Body renders children, but the installed package omits them from its declaration.
const AntCardBody = AntCard.Body as React.ComponentType<
  React.PropsWithChildren<React.ComponentProps<typeof AntCard.Body>>
>;

// Same type, radius, spacing and control tokens the home screen gives Ant Design.
const HOME_SCALE = {
  font_size_base: 14,
  font_size_caption: 12,
  font_size_subhead: 15,
  font_size_heading: 20,
  radius_sm: 8,
  radius_md: 16,
  radius_lg: 20,
  h_spacing_sm: 4,
  h_spacing_md: 8,
  h_spacing_lg: 16,
  v_spacing_sm: 8,
  v_spacing_md: 12,
  v_spacing_lg: 16,
  v_spacing_xl: 24,
  button_height: 48,
  button_height_sm: 44,
  button_font_size: 14,
  button_font_size_sm: 13,
};

const statusColors: Record<string, { background: string; text: string; label: string }> = {
  DELIVERED: { background: '#E7F5EC', text: '#287346', label: 'Delivered' },
  SHIPPED: { background: '#EAF2FF', text: '#315B9A', label: 'On its way' },
  PROCESSING: { background: '#EAF2FF', text: '#315B9A', label: 'Preparing' },
  CONFIRMED: { background: '#EAF2FF', text: '#315B9A', label: 'Confirmed' },
  PAID: { background: '#E7F5EC', text: '#287346', label: 'Paid' },
  PENDING: { background: '#FFF4D6', text: '#8A5B00', label: 'Payment pending' },
  CANCELLED: { background: '#FDECEC', text: '#A62B2B', label: 'Cancelled' },
};

function displayDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

// Rendered inside the screen's AntThemeProvider, so the context is the storefront theme.
function PrimaryAction({ label, onPress }: { label: string; onPress: () => void }) {
  const ui = useContext(AntThemeContext);

  return (
    <AntButton
      type="primary"
      size="small"
      accessibilityRole="button"
      onPress={onPress}
      activeStyle={{ opacity: 0.85 }}
      styles={{
        underlayStyle: { width: 'auto' },
        smallUnderlayContainerRaw: { paddingLeft: 20, paddingRight: 20 },
        smallRawText: { fontSize: ui.button_font_size_sm, fontWeight: '600' },
      }}
      style={StyleSheet.flatten([
        styles.primaryAction,
        { backgroundColor: ui.brand_primary, borderColor: ui.brand_primary },
      ])}
    >
      {label}
    </AntButton>
  );
}

function OrderCard({ order, isDark, onPress }: {
  order: OrderHistoryItem;
  isDark: boolean;
  onPress: () => void;
}) {
  const ui = useContext(AntThemeContext);
  const status = statusColors[order.status?.toUpperCase()] ?? statusColors.PENDING;
  const itemCount = order.items?.reduce((count, item) => count + Number(item.quantity || 0), 0) ?? 0;
  const previewItems = order.items?.slice(0, 3) ?? [];

  return (
    <AntCard
      style={[
        styles.card,
        { backgroundColor: ui.fill_base, borderColor: ui.border_color_base, borderRadius: ui.radius_md },
      ]}
    >
      <AntCardBody style={styles.cardBodyFlush}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`View order ${order.orderNumber}`}
          activeOpacity={0.88}
          onPress={onPress}
          style={styles.orderPressable}
        >
          <View style={styles.orderHeader}>
            <View style={styles.orderHeadingCopy}>
              <Text
                style={[styles.orderNumber, { color: ui.color_text_base, fontSize: ui.font_size_subhead }]}
                numberOfLines={1}
              >
                Order #{order.orderNumber}
              </Text>
              <Text style={[styles.orderDate, { color: ui.color_text_caption, fontSize: ui.font_size_caption }]}>
                {displayDate(order.placedAt)}
              </Text>
            </View>
            <View style={styles.orderActions}>
              <AntBadge
                text={status.label}
                styles={{
                  textDom: {
                    position: 'relative',
                    top: 0,
                    right: 0,
                    minWidth: 26,
                    height: 26,
                    borderRadius: 13,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    backgroundColor: isDark ? `${status.text}22` : status.background,
                  },
                  text: {
                    color: isDark ? '#F5F5F5' : status.text,
                    fontSize: 11,
                    lineHeight: 18,
                    fontWeight: '600',
                  },
                }}
              />
              <Ionicons name="chevron-forward" size={15} color={ui.color_text_caption} />
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: ui.border_color_base }]} />

          {previewItems.length > 0 ? (
            <View style={styles.itemsPreview}>
              {previewItems.map((item, index) => (
                <View key={item.id || `${item.productName}-${index}`} style={styles.itemRow}>
                  <View
                    style={[
                      styles.itemIcon,
                      { borderRadius: ui.radius_sm, backgroundColor: isDark ? '#292929' : '#F7F0EA' },
                    ]}
                  >
                    <Ionicons name="cube-outline" size={16} color={ui.color_text_caption} />
                  </View>
                  <View style={styles.itemCopy}>
                    <Text
                      style={[styles.itemName, { color: ui.color_text_base, fontSize: ui.font_size_base }]}
                      numberOfLines={1}
                    >
                      {item.productName}
                    </Text>
                    <Text
                      style={[styles.itemMeta, { color: ui.color_text_caption, fontSize: ui.font_size_caption }]}
                      numberOfLines={1}
                    >
                      {item.variantTitle ? `${item.variantTitle} · ` : ''}Qty {item.quantity}
                    </Text>
                  </View>
                  <Text style={[styles.itemPrice, { color: ui.color_text_base, fontSize: ui.font_size_base }]}>
                    {formatInr(item.lineTotal)}
                  </Text>
                </View>
              ))}
              {order.items.length > previewItems.length && (
                <Text style={[styles.moreItems, { color: ui.color_text_caption, fontSize: ui.font_size_caption }]}>
                  +{order.items.length - previewItems.length} more item{order.items.length - previewItems.length === 1 ? '' : 's'}
                </Text>
              )}
            </View>
          ) : (
            <Text style={[styles.itemMeta, { color: ui.color_text_caption, fontSize: ui.font_size_caption }]}>
              Order details are unavailable.
            </Text>
          )}

          <View style={[styles.totalRow, { borderTopColor: ui.border_color_base }]}>
            <View>
              <Text style={[styles.totalCaption, { color: ui.color_text_caption, fontSize: ui.font_size_caption }]}>
                {itemCount} {itemCount === 1 ? 'item' : 'items'} · {order.paymentStatus || order.status}
              </Text>
              <Text style={[styles.totalLabel, { color: ui.color_text_base, fontSize: ui.font_size_base }]}>
                Order total
              </Text>
            </View>
            <Text style={[styles.totalValue, { color: ui.color_text_base }]}>{formatInr(order.total)}</Text>
          </View>
        </TouchableOpacity>
      </AntCardBody>
    </AntCard>
  );
}

export default function OrdersScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const inheritedAntTheme = useContext(AntThemeContext);
  const storefront = useStorefrontTheme();
  // Scope the Ant Design treatment to this screen, the same way the home screen does.
  const ui = useMemo(
    () => ({ ...inheritedAntTheme, ...storefront, ...HOME_SCALE }),
    [inheritedAntTheme, storefront],
  );
  const isDark = theme.background !== '#F8F7F4';
  const [orders, setOrders] = useState<OrderHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async (refresh = false) => {
    if (refresh) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      const response = await checkoutApi.listOrders();
      setOrders(Array.isArray(response.items) ? response.items : []);
    } catch (loadError: any) {
      setError(loadError?.message || 'Could not load your orders.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    loadOrders();
  }, [loadOrders]));

  const cardSurface = {
    backgroundColor: ui.fill_base,
    borderColor: ui.border_color_base,
    borderRadius: ui.radius_md,
  };

  return (
    <AntThemeProvider value={ui}>
      <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={[styles.page, { backgroundColor: theme.background }]}>
          <ScreenHeader
            title="My orders"
            accessory={(
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Back to profile"
                activeOpacity={0.7}
                onPress={() => router.replace('/profile')}
                style={styles.headerButton}
              >
                <Ionicons name="close" size={20} color={ui.color_text_base} />
              </TouchableOpacity>
            )}
          />

          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
            refreshControl={(
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => loadOrders(true)}
                tintColor={ui.color_text_base}
                colors={[ui.color_text_base]}
              />
            )}
            showsVerticalScrollIndicator={false}
          >
            <View>
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: ui.color_text_base, fontSize: ui.font_size_heading }]}
              >
                Order history
              </Text>
              <Text style={[styles.subtitle, { color: ui.color_text_caption }]}>
                Your recent purchases and payment status.
              </Text>
            </View>

            {isLoading ? (
              <View style={styles.loadingWrap}>
                <AntActivityIndicator text="Loading your orders…" color={ui.color_text_base} size="small" />
              </View>
            ) : error ? (
              <AntCard style={[styles.card, cardSurface]}>
                <AntCardBody style={styles.messageBody}>
                  <Ionicons name="alert-circle-outline" size={26} color="#B4232F" />
                  <Text style={[styles.messageTitle, { color: ui.color_text_base, fontSize: ui.font_size_subhead }]}>
                    Orders couldn’t load
                  </Text>
                  <Text style={[styles.messageText, { color: ui.color_text_caption }]}>{error}</Text>
                  <PrimaryAction label="Try again" onPress={() => loadOrders()} />
                </AntCardBody>
              </AntCard>
            ) : orders.length === 0 ? (
              <AntCard style={[styles.card, cardSurface]}>
                <AntCardBody style={styles.messageBody}>
                  <View style={[styles.emptyIcon, { backgroundColor: isDark ? '#292929' : '#F7F0EA' }]}>
                    <Ionicons name="bag-handle-outline" size={24} color={ui.color_text_base} />
                  </View>
                  <Text style={[styles.messageTitle, { color: ui.color_text_base, fontSize: ui.font_size_subhead }]}>
                    No orders yet
                  </Text>
                  <Text style={[styles.messageText, { color: ui.color_text_caption }]}>
                    Once you place an order, it will appear here.
                  </Text>
                  <PrimaryAction label="Explore the shop" onPress={() => router.replace('/shop')} />
                </AntCardBody>
              </AntCard>
            ) : (
              <View style={styles.orderList}>
                {orders.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    isDark={isDark}
                    onPress={() => router.push({ pathname: '/orders/[orderId]', params: { orderId: order.id } })}
                  />
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </SafeAreaView>
    </AntThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 20, gap: 16 },

  // ─── Intro ─────────────────────────────────────────
  title: { fontSize: 20, lineHeight: 27, fontWeight: '600', letterSpacing: -0.5 },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 3, fontWeight: '400' },

  // ─── Cards ─────────────────────────────────────────
  card: {
    borderWidth: 1,
    paddingBottom: 0,
    shadowColor: '#151518',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.035,
    shadowRadius: 10,
    elevation: 1,
  },
  cardBodyFlush: { borderTopWidth: 0, paddingVertical: 0, paddingHorizontal: 0 },

  // ─── Order card ────────────────────────────────────
  orderList: { gap: 12 },
  orderPressable: { padding: 16, gap: 14 },
  orderHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  orderActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  orderHeadingCopy: { flex: 1, minWidth: 0, gap: 3 },
  orderNumber: { fontSize: 15, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  orderDate: { fontSize: 12, lineHeight: 17 },
  divider: { height: StyleSheet.hairlineWidth },
  itemsPreview: { gap: 12 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  itemCopy: { flex: 1, minWidth: 0, gap: 2 },
  itemName: { fontSize: 14, lineHeight: 20, fontWeight: '600', letterSpacing: -0.2 },
  itemMeta: { fontSize: 12, lineHeight: 17 },
  itemPrice: { fontSize: 14, lineHeight: 18, fontWeight: '600', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  moreItems: { paddingLeft: 46, fontSize: 12, lineHeight: 17 },
  totalRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  totalCaption: { fontSize: 12, lineHeight: 17, marginBottom: 3 },
  totalLabel: { fontSize: 14, lineHeight: 20, fontWeight: '600', letterSpacing: -0.2 },
  totalValue: { fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },

  // ─── Loading, error and empty states ───────────────
  loadingWrap: { minHeight: 140, alignItems: 'center', justifyContent: 'center' },
  messageBody: {
    borderTopWidth: 0,
    minHeight: 140,
    paddingHorizontal: 24,
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  messageTitle: { marginTop: 2, fontSize: 15, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2, textAlign: 'center' },
  messageText: { textAlign: 'center', fontSize: 13, lineHeight: 19 },
  primaryAction: {
    height: 44,
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: 'center',
    borderRadius: 24,
    borderWidth: 1,
    marginTop: 4,
  },
});