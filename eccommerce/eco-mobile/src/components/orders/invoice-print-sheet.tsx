import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import type { OrderDetail } from '@/services/checkout-api';
import { duration, easing, font, haptics, lightColors, radius, spacing, typography, useAppTheme } from '@/theme';
import { displayOrderStatus, formatOrderDate, formatOrderMoney, orderPayment } from '@/utils/order-display';

export type PrintStage = 'printing' | 'ready' | 'saved';

/** The page is a scaled-down copy of the A4 PDF (src/utils/order-invoice.ts). */
const PAPER_WIDTH = 300;
const PAGE_PADDING = spacing.lg + 2;
const CONTENT_WIDTH = PAPER_WIDTH - PAGE_PADDING * 2;
const PRINTER_WIDTH = PAPER_WIDTH + 40;
const HEAD = { width: 28, height: 12 } as const;
const HEAD_TRAVEL = CONTENT_WIDTH - HEAD.width;
/** Paper advance between passes, and the speed of a pass (ms per point of line height). */
const ADVANCE_MS = 70;
const PASS_MS_PER_PT = 3.4;
const PASS_MS = { min: 90, max: 210 } as const;
const MAX_ITEMS = 3;

/** Paper stays white with dark ink in dark mode, as a printed page would. */
const page = lightColors;

type InvoicePrintSheetProps = {
  order: OrderDetail | null;
  /** `null` hides the sheet. */
  stage: PrintStage | null;
  /** Called once the last line has printed. */
  onPrinted: () => void;
};

/**
 * Shown between tapping "Download invoice" and the share sheet: the invoice is printed
 * in front of the shopper. A print head sweeps across the paper, alternating direction
 * like an inkjet, and each line of the page appears where it passes; between passes the
 * paper advances up out of the printer. The page is a miniature of the PDF they're about
 * to get. Reduce Motion shows the finished page at once.
 */
export function InvoicePrintSheet({ order, stage, onPrinted }: InvoicePrintSheetProps) {
  const { colors, elevation } = useAppTheme();
  const visible = stage !== null && order !== null;
  const document = order && orderPayment(order).hasInvoice ? 'Invoice' : 'Order summary';
  const status =
    stage === 'saved' ? 'Saved to your device'
      : stage === 'ready' ? `${document} ready`
        : `Printing your ${document.toLowerCase()}…`;

  useEffect(() => {
    if (visible) AccessibilityInfo.announceForAccessibility(status);
  }, [visible, status]);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <View style={styles.backdrop} accessibilityViewIsModal>
        <View style={[StyleSheet.absoluteFill, styles.dim]} />
        {order ? <Printer order={order} onPrinted={onPrinted} /> : null}
        <Animated.View
          key={stage ?? 'hidden'}
          entering={FadeIn.duration(duration.fast)}
          accessibilityLiveRegion="polite"
          style={[styles.status, elevation.sm, { backgroundColor: colors.surface.raised }]}>
          {stage === 'ready' || stage === 'saved' ? (
            <Ionicons name="checkmark-circle" size={18} color={colors.status.success.solid} />
          ) : null}
          <Text variant="label" weight="semibold">{status}</Text>
        </Animated.View>
      </View>
    </Modal>
  );
}

type Frame = { y: number; height: number };

function Printer({ order, onPrinted }: { order: OrderDetail; onPrinted: () => void }) {
  const { colors, elevation } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const rows = useMemo(() => invoiceRows(order), [order]);

  const frames = useRef<(Frame | undefined)[]>([]);
  const [paperHeight, setPaperHeight] = useState(0);
  const [measured, setMeasured] = useState(false);
  /** Which line is printing, and how far across: 2.5 = halfway through the third line. */
  const cursor = useSharedValue(0);
  /** How much paper has come out of the printer, in points. */
  const fed = useSharedValue(0);
  const parked = useSharedValue(0);
  const onPrintedRef = useRef(onPrinted);
  onPrintedRef.current = onPrinted;

  const noteFrame = (index: number, frame: Frame) => {
    frames.current[index] = frame;
    if (!measured && rows.every((_, i) => frames.current[i])) setMeasured(true);
  };

  useEffect(() => {
    if (!measured || !paperHeight) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));

    if (reduceMotion) {
      cursor.value = rows.length;
      fed.value = paperHeight;
      parked.value = 1;
      later(200, () => onPrintedRef.current());
      return () => timers.forEach(clearTimeout);
    }

    let at = 140;
    frames.current.forEach((frame, index) => {
      if (!frame) return;
      // Feed the paper until this line sits just above the head…
      later(at, () => {
        fed.value = withTiming(frame.y + frame.height, { duration: ADVANCE_MS, easing: easing.standard });
      });
      at += ADVANCE_MS;
      // …then sweep the head across it, laying the line down.
      const pass = Math.min(PASS_MS.max, Math.max(PASS_MS.min, frame.height * PASS_MS_PER_PT));
      later(at, () => {
        cursor.value = withTiming(index + 1, { duration: pass, easing: Easing.linear });
        if (index % 2 === 0) haptics.selection();
      });
      at += pass + 25;
    });
    // Run out the bottom margin and park the head.
    later(at, () => {
      fed.value = withTiming(paperHeight, { duration: duration.normal, easing: easing.standard });
      parked.value = withTiming(1, { duration: duration.normal });
    });
    later(at + duration.normal + 60, () => onPrintedRef.current());
    return () => timers.forEach(clearTimeout);
  }, [measured, paperHeight, reduceMotion, rows.length, cursor, fed, parked]);

  const paperStyle = useAnimatedStyle(() => ({
    opacity: paperHeight ? 1 : 0,
    transform: [{ translateY: paperHeight - fed.value }],
  }));

  const headStyle = useAnimatedStyle(() => {
    const line = Math.floor(cursor.value);
    const progress = cursor.value - line;
    // Even lines print left to right, odd lines right to left; between lines the head
    // waits where the last pass ended.
    let across = line % 2 === 0 ? progress : 1 - progress;
    if (progress === 0 && line > 0) across = (line - 1) % 2 === 0 ? 1 : 0;
    return { opacity: 1 - parked.value, transform: [{ translateX: across * HEAD_TRAVEL }] };
  });

  const total = formatOrderMoney(order.total, order.currency);

  return (
    <View style={styles.stage} accessible accessibilityLabel={`Invoice for order ${order.orderNumber}, total ${total}`}>
      <View style={[styles.paperWell, paperHeight ? { height: paperHeight } : null]}>
        <Animated.View
          style={[styles.paper, paperStyle]}
          onLayout={(event) => {
            if (!paperHeight) setPaperHeight(Math.ceil(event.nativeEvent.layout.height));
          }}>
          {rows.map((row, index) => (
            <PrintLine key={row.key} index={index} cursor={cursor} style={row.style} onFrame={(frame) => noteFrame(index, frame)}>
              {row.node}
            </PrintLine>
          ))}
        </Animated.View>
      </View>

      {paperHeight ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.head, { top: paperHeight - HEAD.height + 4, backgroundColor: page.text.primary }, headStyle]}>
          <View style={[styles.headNozzle, { backgroundColor: page.surface.default }]} />
        </Animated.View>
      ) : null}

      <View style={[styles.printer, elevation.lg, { backgroundColor: colors.surface.raised, borderColor: colors.border.default }]}>
        <View style={[styles.slot, { backgroundColor: page.text.primary }]} />
        <View style={[styles.tray, { backgroundColor: colors.surface.muted }]} />
      </View>
    </View>
  );
}

/**
 * One printed line. Until the head reaches it, it's covered with blank paper; as the
 * head passes, the cover draws back in the direction of travel, revealing the ink.
 */
function PrintLine({ index, cursor, style, onFrame, children }: {
  index: number;
  cursor: SharedValue<number>;
  style?: StyleProp<ViewStyle>;
  onFrame: (frame: Frame) => void;
  children: ReactNode;
}) {
  const coverStyle = useAnimatedStyle(() => {
    const printed = Math.min(1, Math.max(0, cursor.value - index));
    const width = (1 - printed) * (CONTENT_WIDTH + 4);
    return index % 2 === 0
      ? { width, left: printed * (CONTENT_WIDTH + 4) - 2 }
      : { width, left: -2 };
  });

  return (
    <View
      style={style}
      onLayout={(event) => {
        const { y, height } = event.nativeEvent.layout;
        onFrame({ y, height });
      }}>
      {children}
      <Animated.View pointerEvents="none" style={[styles.cover, coverStyle]} />
    </View>
  );
}

type Row = { key: string; node: ReactNode; style?: StyleProp<ViewStyle> };

/** The PDF's layout, line by line: header, details band, item table, totals, footer. */
function invoiceRows(order: OrderDetail): Row[] {
  const payment = orderPayment(order);
  const money = (value: string) => formatOrderMoney(value, order.currency);
  const items = order.items ?? [];
  const shown = items.slice(0, MAX_ITEMS);
  const hidden = items.length - shown.length;

  const rows: Row[] = [
    {
      key: 'header',
      style: styles.header,
      node: (
        <>
          <Doc style={styles.wordmark}>eco.</Doc>
          <View style={styles.titleBlock}>
            <Doc style={styles.title}>{payment.hasInvoice ? 'Invoice' : 'Order summary'}</Doc>
            <Doc style={styles.reference} numberOfLines={1} ellipsizeMode="middle">{order.orderNumber}</Doc>
          </View>
        </>
      ),
    },
    { key: 'rule', style: styles.heavyRule, node: null },
    {
      key: 'details',
      style: styles.details,
      node: (
        <>
          <Detail label="Order date" value={formatOrderDate(order.placedAt)} />
          <Detail label="Payment" value={payment.status ? displayOrderStatus(payment.status) : '—'} />
          {payment.provider ? <Detail label="Via" value={payment.provider} /> : null}
        </>
      ),
    },
    {
      key: 'table-head',
      style: styles.tableHead,
      node: (
        <>
          <Doc style={[styles.caps, styles.itemColumn]}>Item</Doc>
          <Doc style={[styles.caps, styles.qtyColumn]}>Qty</Doc>
          <Doc style={[styles.caps, styles.amountColumn]}>Amount</Doc>
        </>
      ),
    },
    ...shown.map((item): Row => ({
      key: `item-${item.id}`,
      style: styles.tableRow,
      node: (
        <>
          <View style={styles.itemColumn}>
            <Doc style={styles.strong} numberOfLines={1}>{item.productName}</Doc>
            {item.variantTitle ? <Doc style={styles.muted} numberOfLines={1}>{item.variantTitle}</Doc> : null}
          </View>
          <Doc style={[styles.cell, styles.qtyColumn]}>{item.quantity}</Doc>
          <Doc style={[styles.strong, styles.amountColumn]}>{money(item.lineTotal)}</Doc>
        </>
      ),
    })),
  ];

  if (hidden > 0) {
    rows.push({
      key: 'more',
      style: styles.moreItems,
      node: <Doc style={styles.muted}>+ {hidden} more {hidden === 1 ? 'item' : 'items'}</Doc>,
    });
  }

  const amount = (key: string, label: string, value: string, first = false): Row => ({
    key,
    style: first ? styles.firstAmount : undefined,
    node: (
      <View style={styles.amountRow}>
        <Doc style={styles.cell}>{label}</Doc>
        <Doc style={styles.strong}>{value}</Doc>
      </View>
    ),
  });

  rows.push(amount('subtotal', 'Subtotal', money(order.subtotal), true));
  if (Number(order.discount) > 0) rows.push(amount('discount', 'Discount', `−${money(order.discount)}`));
  rows.push(amount('shipping', 'Shipping', money(order.shippingFee)));
  rows.push(amount('tax', 'Tax', money(order.tax)));
  rows.push({
    key: 'total',
    style: styles.totalLine,
    node: (
      <View style={styles.totalRow}>
        <Doc style={styles.totalText}>{payment.paid ? 'Total paid' : 'Order total'}</Doc>
        <Doc style={styles.totalText}>{money(order.total)}</Doc>
      </View>
    ),
  });
  rows.push({
    key: 'footer',
    style: styles.footer,
    node: <Doc style={styles.muted} numberOfLines={1}>Generated from your eco order record</Doc>,
  });
  return rows;
}

/** Text on the page: fixed size, because the page is a picture of a document. */
function Doc(props: ComponentProps<typeof Text>) {
  return <Text maxFontSizeMultiplier={1} {...props} />;
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Doc style={styles.caps}>{label}</Doc>
      <Doc style={styles.detailValue} numberOfLines={1}>{value}</Doc>
    </View>
  );
}

const small = { ...typography.micro, ...font('regular'), color: page.text.primary };

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing['2xl'] },
  dim: { backgroundColor: page.text.primary, opacity: 0.72 },
  stage: { width: PRINTER_WIDTH, alignItems: 'center' },

  paperWell: { width: PAPER_WIDTH, overflow: 'hidden', justifyContent: 'flex-end' },
  paper: {
    width: PAPER_WIDTH,
    paddingHorizontal: PAGE_PADDING,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    backgroundColor: page.surface.default,
    borderTopLeftRadius: radius.xs,
    borderTopRightRadius: radius.xs,
  },
  cover: { position: 'absolute', top: -1, bottom: -1, backgroundColor: page.surface.default },

  head: {
    position: 'absolute',
    left: (PRINTER_WIDTH - PAPER_WIDTH) / 2 + PAGE_PADDING,
    width: HEAD.width,
    height: HEAD.height,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 3,
  },
  headNozzle: { width: 14, height: 2, borderRadius: 1, marginBottom: 2, opacity: 0.6 },
  printer: {
    width: PRINTER_WIDTH,
    height: 58,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    zIndex: 2,
  },
  slot: { width: PAPER_WIDTH + 8, height: 5, borderRadius: 2.5, marginTop: -2 },
  tray: { position: 'absolute', bottom: 12, width: PAPER_WIDTH - 60, height: 4, borderRadius: 2 },

  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md, paddingBottom: spacing.md },
  heavyRule: { height: 2, backgroundColor: page.text.primary },
  wordmark: { ...typography.headline, ...font('bold'), letterSpacing: -1.4, lineHeight: 26, color: page.text.primary },
  titleBlock: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  title: { ...typography.titleSmall, color: page.text.primary },
  reference: { ...small, ...font('semibold'), color: page.text.secondary, marginTop: 1 },

  details: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: page.border.default,
    backgroundColor: page.surface.sand,
  },
  detail: { flexShrink: 1, gap: 1 },
  detailValue: { ...small, ...font('semibold') },
  caps: { ...typography.badge, color: page.text.secondary },

  tableHead: {
    flexDirection: 'row',
    marginTop: spacing.md,
    paddingVertical: spacing.xs + 1,
    paddingHorizontal: spacing.xs + 2,
    backgroundColor: page.surface.muted,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm - 1,
    paddingHorizontal: spacing.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: page.border.default,
  },
  itemColumn: { flex: 1, minWidth: 0 },
  qtyColumn: { width: 30, textAlign: 'right' },
  amountColumn: { width: 76, textAlign: 'right' },
  strong: { ...small, ...font('semibold') },
  cell: small,
  muted: { ...small, color: page.text.secondary },
  moreItems: { marginTop: spacing.xs, paddingHorizontal: spacing.xs + 2 },

  firstAmount: { marginTop: spacing.md },
  amountRow: { alignSelf: 'flex-end', width: '62%', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  totalLine: { marginTop: spacing.xs + 2 },
  totalRow: {
    alignSelf: 'flex-end',
    width: '62%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.xs + 2,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: page.text.primary,
    backgroundColor: page.surface.muted,
  },
  totalText: { ...typography.label, ...font('bold'), color: page.text.primary },

  footer: {
    marginTop: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: page.border.default,
  },

  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing['2xl'],
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
  },
});
