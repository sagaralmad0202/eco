import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Toast } from '@ant-design/react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KitIcon } from '@/components/home/editorial/kit-icon';
import { DiamondRule, headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { checkoutApi } from '@/services/checkout-api';
import { haptics, useAppTheme } from '@/theme';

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
          <Image source={require('../../../assets/images/payment/success.svg')} style={{ width: s(72.5), height: s(62), marginTop: s(28), marginBottom: s(39.2) }} contentFit="contain" accessible={false} />
          <Text style={line}>Your payment was successful</Text>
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
                <Image source={icon} style={{ width: s(30), height: s(30) }} contentFit="contain" accessible={false} />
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
