import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Toast } from '@ant-design/react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KitIcon } from '@/components/home/editorial/kit-icon';
import { DiamondRule, headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { checkoutApi } from '@/services/checkout-api';
import { duration, easing, haptics, spring, stagger, useAppTheme } from '@/theme';

export type PaidOrder = { orderId: string; orderNumber?: string; paymentId?: string };

const RATINGS = [
  { value: 1, label: 'Unhappy', icon: require('../../../assets/images/payment/rate-1.svg') },
  { value: 2, label: 'Happy', icon: require('../../../assets/images/payment/rate-2.svg') },
  { value: 3, label: 'Love it', icon: require('../../../assets/images/payment/rate-3.svg') },
] as const;

/**
 * PAYMENT SUCCESS pop-up (Figma 973:15535). SUBMIT saves the rating, when a face is picked,
 * and goes to Orders.
 *
 * The parent must clear `order` when leaving: checkout stays mounted in the tab navigator, so
 * navigating alone would leave this pop-up over the next page.
 */
export function PaymentSuccess({ order, onViewOrders, onHome }: {
  order: PaidOrder | null;
  onViewOrders: () => void;
  onHome: () => void;
}) {
  return (
    <Modal visible={!!order} transparent animationType="fade" statusBarTranslucent onRequestClose={onViewOrders}>
      {order ? <SuccessCard key={order.orderId} order={order} onViewOrders={onViewOrders} onHome={onHome} /> : null}
    </Modal>
  );
}

/** The tick springs in and sends out two rings: the one moment of the order worth a flourish. */
function SuccessMark({ width, height, color }: { width: number; height: number; color: string }) {
  const pop = useSharedValue(0);
  const burst = useSharedValue(0);
  useEffect(() => {
    pop.value = withDelay(stagger.max, withSpring(1, spring.bouncy));
    burst.value = withDelay(stagger.max + duration.instant, withTiming(1, { duration: duration.slower * 1.5, easing: easing.enter }));
  }, [pop, burst]);
  const markStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value * 2), transform: [{ scale: 0.4 + 0.6 * pop.value }] }));
  const inner = useAnimatedStyle(() => ({ opacity: burst.value === 0 ? 0 : 0.6 * (1 - burst.value), transform: [{ scale: 1 + 0.6 * burst.value }] }));
  const outer = useAnimatedStyle(() => ({ opacity: burst.value === 0 ? 0 : 0.35 * (1 - burst.value), transform: [{ scale: 1 + 1.1 * burst.value }] }));
  // The rings start on the drawing's own circle: centre 36, 39.5 and radius 22.5 in its 74 x 64 box.
  const unit = Math.min(width / 74, height / 64);
  const radius = 22.5 * unit;
  const ring = {
    position: 'absolute' as const,
    left: width / 2 + (36 - 37) * unit - radius,
    top: height / 2 + (39.5 - 32) * unit - radius,
    width: radius * 2,
    height: radius * 2,
    borderRadius: radius,
    borderWidth: 1.5,
    borderColor: color,
  };
  return (
    <View style={{ width, height }}>
      <Animated.View pointerEvents="none" style={[ring, outer]} />
      <Animated.View pointerEvents="none" style={[ring, inner]} />
      <Animated.View style={markStyle}>
        <Image source={require('../../../assets/images/payment/success.svg')} style={{ width, height }} contentFit="contain" accessible={false} />
      </Animated.View>
    </View>
  );
}

/** A rating face grows a little while it is the chosen one. */
function Face({ chosen, icon, size }: { chosen: boolean; icon: number; size: number }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.value = withSpring(chosen ? 1.16 : 1, chosen ? spring.bouncy : spring.snappy);
  }, [chosen, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={style}>
      <Image source={icon} style={{ width: size, height: size }} contentFit="contain" accessible={false} />
    </Animated.View>
  );
}

function SuccessCard({ order, onViewOrders, onHome }: { order: PaidOrder; onViewOrders: () => void; onHome: () => void }) {
  const { colors } = useAppTheme();
  const { height } = useWindowDimensions();
  const { s, fs, gutter } = useEditorialLayout();
  const insets = useSafeAreaInsets();
  const { ink, body, label, rule, sheet, button, onButton } = colors.editorial;
  const [rating, setRating] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!rating) return onViewOrders();
    setBusy(true);
    try {
      await checkoutApi.rateOrder(order.orderId, rating);
      haptics.success();
      Toast.success('Thank you for rating', 1.5);
    } catch {
      Toast.fail('Your order is placed, but the rating couldn’t be saved.', 2.5);
    }
    // A rating is optional, so a failed one never keeps the shopper from their order.
    onViewOrders();
  };

  const buttonText = [headingFace, { fontSize: fs(16), lineHeight: fs(16) * 1.5 }];
  const line = [headingFace, { color: body, fontSize: fs(18), lineHeight: fs(18) * (24 / 18), textAlign: 'center' as const }];
  // The kit's card starts 105 down its 797-tall page; short screens get what is left, evenly.
  const top = Math.max(insets.top + 8, Math.min(height * (105 / 797), (height - s(474.5)) / 2));
  return (
    <View style={[styles.backdrop, { paddingHorizontal: gutter, paddingTop: top, paddingBottom: insets.bottom + 8 }]}>
      <View style={{ width: '100%', maxWidth: Math.min(s(343), 440), flexShrink: 1, backgroundColor: sheet }}>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingTop: s(23.2), paddingHorizontal: s(14.3), paddingBottom: s(28.5) }}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={[headingFace, { color: ink, fontSize: fs(18), lineHeight: fs(18) * (40 / 18), letterSpacing: 4, textAlign: 'center' }]}>PAYMENT SUCCESS</Text>
          <View style={{ marginTop: s(28), marginBottom: s(39.2) }}>
            <SuccessMark width={s(72.5)} height={s(62)} color={colors.editorial.accent} />
          </View>
          <Reveal delay={stagger.max}>
            <Text style={line}>Your payment was successful</Text>
          </Reveal>
          <Text selectable style={[headingFace, { color: label, fontSize: fs(15), lineHeight: fs(15) * 1.6, marginTop: s(1.8), textAlign: 'center' }]}>
            {order.paymentId ? 'Payment ID  ' : 'Order  '}
            <Text style={[headingFace, { color: body, fontSize: fs(15) }]}>{order.paymentId ?? order.orderNumber}</Text>
          </Text>
          <DiamondRule color={label} style={{ marginTop: s(18.6), marginBottom: s(18.7) }} />
          <Text style={line}>Rate your purchase</Text>
          <View accessibilityRole="radiogroup" style={[styles.row, { gap: s(60) - Math.max(44, s(44)), marginTop: s(4.9) }]}>
            {RATINGS.map(({ value, label: name, icon }) => (
              <Touchable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={name}
                accessibilityState={{ checked: rating === value, disabled: busy }}
                disabled={busy}
                onPress={() => { haptics.selection(); setRating(rating === value ? null : value); }}
                style={[styles.face, { width: Math.max(44, s(44)), height: Math.max(44, s(44)), borderColor: rating === value ? ink : 'transparent', opacity: rating && rating !== value ? 0.45 : 1 }]}
              >
                <Face chosen={rating === value} icon={icon} size={s(30)} />
              </Touchable>
            ))}
          </View>
          <View style={[styles.row, { gap: s(8.6), marginTop: s(36), alignSelf: 'stretch', paddingRight: s(7.7) }]}>
            <Touchable accessibilityRole="button" accessibilityLabel={rating ? 'Submit rating and view orders' : 'View orders'} accessibilityState={{ busy }} disabled={busy} onPress={() => void submit()} style={[styles.button, { flex: 132, backgroundColor: button, minHeight: Math.max(44, s(48)) }]}>
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[buttonText, { color: onButton }]}>{busy ? 'SAVING' : 'SUBMIT'}</Text>
            </Touchable>
            <Touchable accessibilityRole="button" disabled={busy} onPress={onHome} style={[styles.button, { flex: 166, borderWidth: 1, borderColor: rule, minHeight: Math.max(44, s(48)) }]}>
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[buttonText, { color: ink }]}>BACK TO HOME</Text>
            </Touchable>
          </View>
        </ScrollView>
        <Touchable accessibilityRole="button" accessibilityLabel="Close" disabled={busy} onPress={onViewOrders} style={[styles.close, { top: s(20) - 22, right: s(20) - 22 }]}>
          <KitIcon name="close" size={s(24)} color={ink} />
        </Touchable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center' },
  face: { borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  close: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
