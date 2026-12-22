import { Ionicons } from '@expo/vector-icons';
import { Toast } from '@ant-design/react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { KitHeader } from '@/components/orders/kit-header';
import { ORDER_ROW_TEXT_INSET, OrderRow, OrderRowSkeleton } from '@/components/orders/order-row';
import { Reveal, staggerDelay } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useBackTo } from '@/hooks/use-back-to';
import { checkoutApi, type OrderHistoryItem } from '@/services/checkout-api';
import { borderWidth, haptics, layout, spacing, spring, useAppTheme } from '@/theme';

type Filter = 'all' | 'active' | 'delivered' | 'cancelled';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'In progress' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

/** Which filter an order belongs to. Anything not finished or cancelled is still in progress. */
function filterOf(status: string): Exclude<Filter, 'all'> {
  const value = status?.toUpperCase();
  if (value === 'DELIVERED') return 'delivered';
  if (value === 'CANCELLED') return 'cancelled';
  return 'active';
}

/** The lists that open from the Orders menu; `all` is the whole history. */
const SHOWN: Record<string, { title: string; empty: string; includes: (status: string) => boolean }> = {
  open: { title: 'Open items', empty: 'Nothing open right now', includes: (status) => ['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED'].includes(status) },
  shipped: { title: 'Shipments', empty: 'Nothing on its way right now', includes: (status) => status === 'SHIPPED' },
};

const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

function monthOf(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Earlier' : MONTH.format(date);
}

type MonthSection = { title: string; data: OrderHistoryItem[] };

/** Orders arrive newest first; group them by the month they were placed, keeping that order. */
function groupByMonth(orders: OrderHistoryItem[]): MonthSection[] {
  const sections: MonthSection[] = [];
  for (const order of orders) {
    const title = monthOf(order.placedAt);
    const current = sections[sections.length - 1];
    if (current?.title === title) current.data.push(order);
    else sections.push({ title, data: [order] });
  }
  return sections;
}

/**
 * Order history in the kit's style, like checkout: filter tabs pinned under the title,
 * orders grouped by month under small-caps headings that stick while you scroll, and rows
 * that lead with status and product rather than reference numbers.
 */
export default function OrdersScreen() {
  const router = useRouter();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const goBack = useBackTo(show ? '/order-menu' : '/profile');
  const { colors, isDark } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const shown = show ? SHOWN[show] : undefined;
  const [allOrders, setOrders] = useState<OrderHistoryItem[]>([]);
  const orders = useMemo(
    () => (shown ? allOrders.filter((order) => shown.includes(order.status?.toUpperCase())) : allOrders),
    [allOrders, shown],
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const hasOrders = useRef(false);

  const loadOrders = useCallback(async (refresh = false) => {
    if (refresh) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      const response = await checkoutApi.listOrders();
      const items = Array.isArray(response.items) ? response.items : [];
      hasOrders.current = items.length > 0;
      setOrders(items);
      setError(null);
    } catch (loadError: unknown) {
      // With orders already on screen, keep them and say so; otherwise show the error state.
      if (hasOrders.current) Toast.fail('Couldn’t refresh your orders. Pull down to try again.', 2.5);
      else setError(loadError instanceof Error ? loadError.message : 'Check your connection and try again.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void loadOrders();
  }, [loadOrders]));

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: orders.length, active: 0, delivered: 0, cancelled: 0 };
    for (const order of orders) result[filterOf(order.status)] += 1;
    return result;
  }, [orders]);

  // Offer only tabs that have orders, and only when there's more than one kind to tell apart.
  const tabs = FILTERS.filter((option) => option.value === 'all' || counts[option.value] > 0);
  const showTabs = !shown && tabs.length > 2;
  const activeFilter = !shown && filter !== 'all' && counts[filter] > 0 ? filter : 'all';

  const sections = useMemo(
    () => groupByMonth(activeFilter === 'all' ? orders : orders.filter((order) => filterOf(order.status) === activeFilter)),
    [orders, activeFilter],
  );

  const firstLoad = isLoading && allOrders.length === 0 && !error;

  return (
    <View style={[styles.screen, { backgroundColor: colors.editorial.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KitHeader backLabel={show ? 'Back to orders' : 'Back to my account'} onBack={goBack} />
      <SectionTitle style={{ marginTop: s(14), marginBottom: s(8) }}>{shown?.title ?? 'Orders'}</SectionTitle>

      {firstLoad ? (
        <OrdersSkeleton />
      ) : error ? (
        <MessageState
          icon="cloud-offline-outline"
          title="Couldn’t load your orders"
          body={error}
          action="Try again"
          onAction={() => void loadOrders()}
        />
      ) : orders.length === 0 ? (
        <MessageState
          icon="bag-handle-outline"
          title={shown?.empty ?? 'No orders yet'}
          body={shown ? 'Your earlier orders are in Order History.' : 'When you place an order, you’ll find it here with its delivery status.'}
          action="Start shopping"
          onAction={() => router.navigate('/shop')}
        />
      ) : (
        <>
          {showTabs ? (
            <FilterTabs
              tabs={tabs}
              counts={counts}
              value={activeFilter}
              onChange={setFilter}
            />
          ) : null}
          <SectionList
            sections={sections}
            keyExtractor={(order) => order.id}
            stickySectionHeadersEnabled
            showsVerticalScrollIndicator={false}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => void loadOrders(true)}
                tintColor={colors.text.primary}
                colors={[colors.text.primary]}
                progressBackgroundColor={colors.surface.raised}
              />
            }
            renderSectionHeader={({ section }) => (
              <View style={[styles.sectionHeader, { backgroundColor: colors.editorial.page }]}>
                <Text accessibilityRole="header" style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12), letterSpacing: fs(12) * 0.2 }]}>{section.title.toUpperCase()}</Text>
              </View>
            )}
            renderItem={({ item, index }) => (
              <Reveal delay={staggerDelay(Math.min(index, 4))}>
                <OrderRow
                  kit
                  order={item}
                  onPress={() => router.push({ pathname: '/orders/[orderId]', params: { orderId: item.id, ...(show ? { show } : {}) } })}
                  style={styles.row}
                />
              </Reveal>
            )}
            ItemSeparatorComponent={() => <View style={[styles.rule, { backgroundColor: colors.editorial.rule }]} />}
          />
        </>
      )}
    </View>
  );
}

type FilterTabsProps = {
  tabs: { value: Filter; label: string }[];
  counts: Record<Filter, number>;
  value: Filter;
  onChange: (value: Filter) => void;
};

/** Text tabs with an ink underline that glides to the chosen one. */
function FilterTabs({ tabs, counts, value, onChange }: FilterTabsProps) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const layouts = useRef<Partial<Record<Filter, { x: number; width: number }>>>({});
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useRef(false);

  const moveTo = useCallback((target: Filter) => {
    const frame = layouts.current[target];
    if (!frame) return;
    // The first placement is instant; after that the underline springs across.
    if (placed.current) {
      x.value = withSpring(frame.x, spring.snappy);
      width.value = withSpring(frame.width, spring.snappy);
    } else {
      x.value = frame.x;
      width.value = frame.width;
      placed.current = true;
    }
  }, [x, width]);

  useEffect(() => {
    moveTo(value);
  }, [value, moveTo]);

  const indicatorStyle = useAnimatedStyle(() => ({ width: width.value, transform: [{ translateX: x.value }] }));

  return (
    <View accessibilityRole="tablist" style={[styles.tabs, { gap: Math.min(s(17), spacing['2xl']), borderBottomColor: colors.border.default }]}>
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${tab.label}, ${counts[tab.value]} ${counts[tab.value] === 1 ? 'order' : 'orders'}`}
            hitSlop={{ top: 4, bottom: 4 }}
            onLayout={(event) => {
              const { x: left, width: tabWidth } = event.nativeEvent.layout;
              layouts.current[tab.value] = { x: left, width: tabWidth };
              if (tab.value === value) moveTo(tab.value);
            }}
            onPress={() => {
              if (selected) return;
              haptics.selection();
              onChange(tab.value);
            }}
            style={styles.tab}>
            <Text style={[headingFace, { color: selected ? colors.editorial.ink : colors.editorial.muted, fontSize: fs(14) }]}>
              {tab.label}
            </Text>
            <Text style={[headingFace, styles.tabCount, { color: colors.editorial.muted, fontSize: fs(11) }]}>{counts[tab.value]}</Text>
          </Pressable>
        );
      })}
      <Animated.View style={[styles.indicator, { backgroundColor: colors.editorial.accent }, indicatorStyle]} />
    </View>
  );
}

function MessageState({ icon, title, body, action, onAction }: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  action: string;
  onAction: () => void;
}) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, body: bodyColor, button, onButton, accent } = colors.editorial;
  return (
    <Reveal style={styles.message}>
      <Ionicons name={icon} size={s(34)} color={accent} style={{ marginBottom: s(12) }} />
      <Text accessibilityRole="header" style={[headingFace, { color: ink, fontSize: fs(18), textAlign: 'center' }]}>{title}</Text>
      <Text style={[headingFace, styles.messageBody, { color: bodyColor, fontSize: fs(14), lineHeight: fs(14) * 1.5, textAlign: 'center' }]}>{body}</Text>
      <Touchable accessibilityRole="button" onPress={onAction} style={[styles.messageAction, { backgroundColor: button, minHeight: 48, paddingHorizontal: s(28), alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={[headingFace, { color: onButton, fontSize: fs(14), letterSpacing: 2 }]}>{action.toUpperCase()}</Text>
      </Touchable>
    </Reveal>
  );
}

/** First load: the tabs, a month heading and four rows, where the real ones will appear. */
function OrdersSkeleton() {
  const { colors } = useAppTheme();
  return (
    <Skeleton label="Loading your orders" style={styles.screen}>
      <View style={[styles.tabs, styles.tabsSkeleton, { borderBottomColor: colors.border.default }]}>
        {[28, 92, 76].map((boneWidth) => <Bone key={boneWidth} width={boneWidth} height={14} />)}
      </View>
      <View style={[styles.list, styles.listContent]}>
        <View style={styles.sectionHeader}>
          <Bone width={112} height={11} />
        </View>
        {[0, 1, 2, 3].map((key) => (
          <View key={key}>
            {key > 0 ? <View style={[styles.rule, { backgroundColor: colors.border.default }]} /> : null}
            <OrderRowSkeleton style={styles.row} />
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

const TAB_HEIGHT = 46;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabs: {
    flexDirection: 'row',
    gap: spacing['2xl'],
    height: TAB_HEIGHT,
    paddingHorizontal: layout.gutter,
    borderBottomWidth: borderWidth.hairline,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  tabsSkeleton: { alignItems: 'center' },
  tab: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 1 },
  tabCount: { marginTop: 1 },
  indicator: { position: 'absolute', left: 0, bottom: -0.5, height: 2, borderRadius: 1 },
  list: { flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  listContent: { paddingHorizontal: layout.gutter, paddingBottom: spacing['3xl'] },
  sectionHeader: { paddingTop: spacing['2xl'], paddingBottom: spacing.sm },
  row: { paddingVertical: spacing.lg + 2 },
  rule: { height: borderWidth.hairline, marginLeft: ORDER_ROW_TEXT_INSET },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing['3xl'], paddingBottom: spacing['5xl'] },
  messageBody: { marginTop: spacing.sm, maxWidth: 300 },
  messageAction: { alignSelf: 'center', marginTop: spacing.xl },
});
