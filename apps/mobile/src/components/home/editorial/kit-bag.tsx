import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FadeImage } from '@/components/ui/fade-image';
import { RollingText } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useKeyboardOpen } from '@/hooks/use-keyboard-open';
import { useAppTheme } from '@/theme';

import { KitIcon, type KitIconName } from './kit-icon';
import { headingFace, useEditorialLayout, kitBarHeight } from './primitives';

type KitBagItemProps = {
  name: string;
  brand?: string;
  /** Colour and size, set beside the stepper. */
  variant?: string | null;
  outOfStock?: boolean;
  image?: string | null;
  quantity: number;
  price: string;
  busy?: boolean;
  /** Left out: the button is dimmed. */
  onDecrease?: () => void;
  onIncrease?: () => void;
  decreaseLabel?: string;
  onOpen?: () => void;
  onHold?: () => void;
};

/**
 * One line of the kit's cart (313 × 134): a 100 × 133.33 photo, the brand (14/20, tracking 2), the
 * name (12/18), round 24pt −/+ with their centres 54 apart, then the price (15/24).
 */
export function KitBagItem({ name, brand, variant, outOfStock, image, quantity, price, busy, onDecrease, onIncrease, decreaseLabel, onOpen, onHold }: KitBagItemProps) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, label, band, muted } = colors.editorial;
  const circle = s(24);
  const step = (kind: 'minus' | 'plus', text: string, onPress?: () => void) => (
    <Touchable accessibilityRole="button" accessibilityLabel={text} disabled={!onPress || busy} hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }} onPress={onPress} style={{ width: circle, height: circle, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: circle / 2, borderWidth: 1, borderColor: '#C4C4C4', opacity: 0.2 }]} />
      <KitIcon name={kind} size={s(16)} color={label} style={{ opacity: onPress ? 1 : 0.35 }} />
    </Touchable>
  );

  return (
    <View style={styles.row}>
      <Touchable
        accessibilityLabel={`View details for ${name}`}
        accessible={!!onOpen}
        disabled={!onOpen}
        activeOpacity={0.85}
        onPress={onOpen}
        onLongPress={onHold}
        style={[styles.center, { width: s(100), height: s(133.33), backgroundColor: band, overflow: 'hidden' }]}
      >
        {image ? <FadeImage source={{ uri: image }} style={StyleSheet.absoluteFill} displayWidth={s(100)} accessible={false} /> : <Ionicons name="bag-handle-outline" size={24} color={muted} />}
      </Touchable>
      <View style={[styles.flex, { marginLeft: s(10.7), paddingTop: s(7) }]}>
        <Touchable activeOpacity={0.7} disabled={!onOpen} onPress={onOpen} onLongPress={onHold} style={{ gap: s(6) }}>
          {brand ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink, fontSize: fs(14), lineHeight: fs(14) * (20 / 14), letterSpacing: 2 }]}>{brand.toUpperCase()}</Text>
          ) : null}
          <Text numberOfLines={brand ? 1 : 2} maxFontSizeMultiplier={1.5} style={[headingFace, { color: label, fontSize: fs(12), lineHeight: fs(12) * 1.5 }]}>{name}</Text>
        </Touchable>
        <View style={[styles.row, styles.middle, { marginTop: s(12) }]}>
          {step('minus', decreaseLabel ?? `Decrease ${name} quantity`, onDecrease)}
          <View style={[styles.center, { minWidth: s(30) }]}>
            {busy ? <ActivityIndicator size="small" color={ink} style={styles.busy} /> : <RollingText accessibilityLabel={`Quantity ${quantity}`} maxFontSizeMultiplier={1.3} style={[headingFace, { color: ink, fontSize: fs(14), lineHeight: fs(14) * 1.2 }]}>{quantity}</RollingText>}
          </View>
          {step('plus', `Increase ${name} quantity`, onIncrease)}
          {outOfStock || variant ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, styles.flex, { marginLeft: s(16), color: outOfStock ? colors.status.danger.text : label, fontSize: fs(12), lineHeight: fs(12) * 1.5 }]}>
              {outOfStock ? 'Out of stock' : variant}
            </Text>
          ) : null}
        </View>
        <RollingText containerStyle={{ marginTop: s(12) }} maxFontSizeMultiplier={1.5} style={[headingFace, { color: colors.editorial.price, fontSize: fs(15), lineHeight: fs(15) * 1.6 }]}>{price}</RollingText>
      </View>
    </View>
  );
}

/**
 * The kit's full-width black bar (56 tall): a 20pt icon, 24 of space, then the label (16/26).
 * `bottomInset` clears the phone's bottom edge with page-coloured space under the bar, dropped
 * while the keyboard covers that edge.
 */
export function KitBlackBar({ icon, label, a11y, busy, disabled, bottomInset = 0, onPress }: {
  icon?: KitIconName;
  label: string;
  a11y?: string;
  busy?: boolean;
  disabled?: boolean;
  bottomInset?: number;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { button, onButton, sheet } = colors.editorial;
  const keyboardOpen = useKeyboardOpen();
  const off = !!disabled || !!busy;
  return (
    <View style={{ backgroundColor: sheet, paddingBottom: keyboardOpen ? 0 : bottomInset }}>
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={a11y ?? label}
        accessibilityState={{ disabled: off, busy: !!busy }}
        disabled={off}
        activeOpacity={0.85}
        onPress={onPress}
        style={{ backgroundColor: button, opacity: disabled ? 0.5 : 1 }}
      >
        <View style={[styles.row, styles.middle, styles.bar, { minHeight: kitBarHeight(s), gap: s(24) }]}>
          {busy ? <ActivityIndicator color={onButton} /> : icon ? <KitIcon name={icon} size={s(20)} color={onButton} /> : null}
          <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: onButton, fontSize: fs(16), lineHeight: fs(16) * (26 / 16), letterSpacing: 0.16 }]}>{label.toUpperCase()}</Text>
        </View>
      </Touchable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row' },
  middle: { alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  bar: { justifyContent: 'center' },
  // The spinner is taller than the digit it replaces: keep the row still.
  busy: { height: 16 },
});
