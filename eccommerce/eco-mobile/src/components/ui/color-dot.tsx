import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { MULTICOLOUR_SWATCH } from '@/services/products-api';
import { useAppTheme } from '@/theme';

/** The split used for a multicolour garment, which has no single swatch. */
const MULTI = ['#D9534F', '#F0AD4E', '#5CB85C', '#428BCA'];

/**
 * A round colour swatch. Pass a hex, or MULTICOLOUR_SWATCH for a garment with
 * several prominent colours. Decorative: put the colour's name in the label of
 * whatever contains it.
 */
export function ColorDot({ color, size = 10, style }: { color: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  const frame = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderColor: colors.border.strong,
  };
  if (color === MULTICOLOUR_SWATCH) {
    return (
      <View style={[styles.dot, frame, styles.split, style]} accessible={false}>
        {MULTI.map((c) => (
          <View key={c} style={[styles.quarter, { backgroundColor: c }]} />
        ))}
      </View>
    );
  }
  return <View style={[styles.dot, frame, { backgroundColor: color }, style]} accessible={false} />;
}

const styles = StyleSheet.create({
  dot: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  split: { flexDirection: 'row', flexWrap: 'wrap' },
  quarter: { width: '50%', height: '50%' },
});
