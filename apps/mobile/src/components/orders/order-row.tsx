import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { FadeImage } from '@/components/ui/fade-image';
import { PressableScale } from '@/components/ui/pressable';
import { Bone } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import type { OrderHistoryItem } from '@/services/checkout-api';
import { pressScale, spacing, useAppTheme } from '@/theme';
import { formatInr } from '@/utils/currency';
import { deliveryMessage, formatOrderDate, orderStatusBadge } from '@/utils/order-display';

/** Portrait product photo (4:5), a touch larger than a list icon so the clothes read. */
const THUMBNAIL = { width: 72, height: 90 } as const;
const THUMBNAIL_RADIUS = 10;
const GAP = spacing.lg;
/** Where the row's text starts; dividers between rows are inset to it, as in iOS lists. */
export const ORDER_ROW_TEXT_INSET = THUMBNAIL.width + GAP;

const SHORT_DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

/** "28 Nov" this year, "28 Nov 2025" before that. */
function orderDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.getFullYear() === new Date().getFullYear() ? SHORT_DATE.format(date) : formatOrderDate(value);
}

type OrderRowProps = {
  order: OrderHistoryItem;
  onPress: () => void;
  /** The kit's look (Tenor Sans, square photo, price colour), for the Orders page. */
  kit?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * One order, read the way a shopper thinks about it — where is it, what was it, what did
 * it cost:
 *
 *   ┌──────┐  ● Delivered                 21 Nov
 *   │ photo│  Leather Tote Bag
 *   │      │  Black / One Size
 *   └──────┘  ₹105.30
 *
 * Status leads in words with a small coloured dot (no pill on every row). Several items
 * show as a stack of photos; a cancelled order's photo is dimmed. The long order
 * reference lives on the details page. Used by the order history and by Profile's
 * "Last order", so both read the same.
 */
export function OrderRow({ order, onPress, kit = false, style }: OrderRowProps) {
  const { colors } = useAppTheme();
  const { fs } = useEditorialLayout();
  const { ink, body, muted, price } = colors.editorial;
  const face = (color: string, size: number) => (kit ? [headingFace, { color, fontSize: fs(size), lineHeight: fs(size) * 1.45 }] : null);
  const status = orderStatusBadge(order.status);
  const cancelled = order.status?.toUpperCase() === 'CANCELLED';
  const refunded = order.paymentStatus?.toUpperCase() === 'REFUNDED';
  const items = order.items ?? [];
  const first = items[0];
  const others = items.length - 1;
  const quantity = first ? Number(first.quantity || 0) : 0;

  const statusLabel = refunded ? `${status.label} · Refunded` : status.label;
  const dotColor = cancelled ? colors.icon.tertiary : colors.status[status.tone].solid;
  const title = first?.productName ?? 'Order details unavailable';
  const detail = others > 0
    ? `+ ${others} more ${others === 1 ? 'item' : 'items'}`
    : [first?.variantTitle, quantity > 1 ? `Qty ${quantity}` : null].filter(Boolean).join(' · ');
  const date = orderDate(order.placedAt);
  const total = formatInr(order.total);
  const delivery = deliveryMessage(order.delivery);

  return (
    <PressableScale
      scaleTo={pressScale.subtle}
      onPress={onPress}
      accessibilityLabel={[statusLabel, title, detail, delivery, total, date ? `ordered ${date}` : null].filter(Boolean).join(', ')}
      accessibilityHint="Opens the order details"
      style={[styles.row, style]}>
      <OrderThumbnail uri={first?.imageUrl} stacked={others > 0} dimmed={cancelled} square={kit} />
      <View style={styles.text}>
        <View style={styles.statusRow}>
          <View style={[styles.dot, { backgroundColor: dotColor }]} />
          <Text variant="label" weight="semibold" tone={cancelled ? 'secondary' : 'primary'} numberOfLines={1} style={[styles.status, face(cancelled ? muted : ink, 12)]}>
            {statusLabel}
          </Text>
          {date ? <Text variant="bodySmall" tone="tertiary" style={face(muted, 12)}>{date}</Text> : null}
        </View>
        <Text variant="body" numberOfLines={1} style={[styles.title, face(ink, 14)]}>{title}</Text>
        {detail ? <Text variant="bodySmall" tone="secondary" numberOfLines={1} style={face(body, 12)}>{detail}</Text> : null}
        {delivery ? <Text variant="bodySmall" tone="secondary" numberOfLines={1} style={face(ink, 12)}>{delivery}</Text> : null}
        <Text variant="label" weight="semibold" tone={cancelled ? 'secondary' : 'primary'} style={[styles.total, face(cancelled ? muted : price, 15)]}>{total}</Text>
      </View>
    </PressableScale>
  );
}

/** The first item's photo; with more items, a second card peeks out behind it. */
function OrderThumbnail({ uri, stacked, dimmed, square }: { uri?: string | null; stacked: boolean; dimmed: boolean; square: boolean }) {
  const { colors } = useAppTheme();
  const [failed, setFailed] = useState(false);

  return (
    <View style={styles.thumbnailFrame}>
      {stacked ? (
        <View style={[styles.stackCard, { backgroundColor: colors.surface.muted, borderColor: colors.background.default }, square && styles.square]} />
      ) : null}
      <View style={[styles.thumbnail, { backgroundColor: colors.surface.sand }, square && styles.square, dimmed && styles.dimmed]}>
        {uri && !failed ? (
          <FadeImage accessible={false} source={{ uri }} style={styles.fill} resizeMode="cover" displayWidth={THUMBNAIL.width} onError={() => setFailed(true)} />
        ) : null}
      </View>
    </View>
  );
}

/** Bones for one `OrderRow`. Place inside a `Skeleton`. */
export function OrderRowSkeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.row, style]}>
      <Bone width={THUMBNAIL.width} height={THUMBNAIL.height} radius={THUMBNAIL_RADIUS} />
      <View style={[styles.text, styles.boneStack]}>
        <View style={styles.statusRow}>
          <Bone width="38%" height={14} />
          <View style={styles.status} />
          <Bone width={40} height={12} />
        </View>
        <Bone width="66%" height={14} />
        <Bone width="40%" height={12} />
        <Bone width={64} height={14} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: GAP },
  fill: { width: '100%', height: '100%' },
  thumbnailFrame: { width: THUMBNAIL.width, height: THUMBNAIL.height },
  thumbnail: { ...THUMBNAIL, borderRadius: THUMBNAIL_RADIUS, overflow: 'hidden' },
  stackCard: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: 7,
    right: -7,
    borderRadius: THUMBNAIL_RADIUS,
    borderWidth: 1.5,
  },
  square: { borderRadius: 0 },
  dimmed: { opacity: 0.5 },
  text: { flex: 1, minWidth: 0, paddingTop: 1 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  status: { flex: 1 },
  title: { marginTop: spacing.xs + 2 },
  total: { marginTop: spacing.sm },
  boneStack: { gap: spacing.sm },
});
