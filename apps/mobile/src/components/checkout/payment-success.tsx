import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Toast } from '@ant-design/react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';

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
 * PAYMENT SUCCESS pop-up (Figma 973:15535). The black button is VIEW ORDERS until a face is
 * picked, then the kit's SUBMIT, which saves the rating and goes to Orders as well.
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
  const { ink, body, muted, rule, page, button, onButton } = colors.editorial;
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

  const buttonText = [headingFace, { fontSize: fs(15) }];
  return (
    <View style={[styles.backdrop, { padding: gutter }]}>
      <View style={{ width: '100%', maxWidth: Math.min(s(343), 440), maxHeight: height - gutter * 4, backgroundColor: page }}>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingTop: s(34), paddingHorizontal: s(15), paddingBottom: s(28) }}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={[headingFace, { color: ink, fontSize: fs(18), letterSpacing: fs(18) * 0.22, textAlign: 'center' }]}>PAYMENT SUCCESS</Text>
          <Image source={require('../../../assets/images/payment/success.svg')} style={{ width: s(74), height: s(64), marginTop: s(36), marginBottom: s(38) }} contentFit="contain" accessible={false} />
          <Text style={[headingFace, { color: ink, fontSize: fs(18), textAlign: 'center' }]}>Your payment was successful</Text>
          <Text selectable style={[headingFace, { color: body, fontSize: fs(14), marginTop: s(6), textAlign: 'center' }]}>
            {order.paymentId ? 'Payment ID ' : 'Order '}
            <Text style={[headingFace, { color: ink, fontSize: fs(14) }]}>{order.paymentId ?? order.orderNumber}</Text>
          </Text>
          <DiamondRule color={muted} style={{ marginTop: s(20), marginBottom: s(20) }} />
          <Text style={[headingFace, { color: ink, fontSize: fs(18), textAlign: 'center' }]}>Rate your purchase</Text>
          <View accessibilityRole="radiogroup" style={[styles.row, { gap: s(16), marginTop: s(8) }]}>
            {RATINGS.map(({ value, label, icon }) => (
              <Touchable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: rating === value, disabled: busy }}
                disabled={busy}
                onPress={() => { haptics.selection(); setRating(rating === value ? null : value); }}
                style={[styles.face, { borderColor: rating === value ? ink : 'transparent', opacity: rating && rating !== value ? 0.45 : 1 }]}
              >
                <Image source={icon} style={{ width: s(30), height: s(30) }} contentFit="contain" accessible={false} />
              </Touchable>
            ))}
          </View>
          <View style={[styles.row, { gap: s(8), alignSelf: 'stretch', marginTop: s(34) }]}>
            <Touchable accessibilityRole="button" accessibilityState={{ busy }} disabled={busy} onPress={() => void submit()} style={[styles.button, { flex: 131, backgroundColor: button, minHeight: Math.max(44, s(48)) }]}>
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[buttonText, { color: onButton }]}>{busy ? 'SAVING' : rating ? 'SUBMIT' : 'VIEW ORDERS'}</Text>
            </Touchable>
            <Touchable accessibilityRole="button" disabled={busy} onPress={onHome} style={[styles.button, { flex: 165, borderWidth: 1, borderColor: rule, minHeight: Math.max(44, s(48)) }]}>
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[buttonText, { color: ink }]}>BACK TO HOME</Text>
            </Touchable>
          </View>
        </ScrollView>
        <Touchable accessibilityRole="button" accessibilityLabel="Close" disabled={busy} onPress={onViewOrders} style={styles.close}>
          <Ionicons name="close-outline" size={26} color={ink} />
        </Touchable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center' },
  face: { minWidth: 44, minHeight: 44, borderRadius: 999, borderWidth: 1, padding: 4, alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  close: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
