import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { ColorDot } from '@/components/ui/color-dot';
import { PressableScale } from '@/components/ui/pressable';
import { spring, useAppTheme } from '@/theme';

const SIZE = 44;
const BORDER = 1.5;

/**
 * Colour choice on the product page. Selecting it draws a focus ring that springs in
 * around the dot while the dot settles slightly smaller, leaving a clean gap between the
 * two; the previous choice's ring springs out at the same time. Honours Reduce Motion.
 */
export function ColourSwatch({ name, color, selected, inStock, onSelect }: {
  name: string;
  color: string;
  selected: boolean;
  inStock: boolean;
  onSelect: () => void;
}) {
  const { colors } = useAppTheme();
  const progress = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(selected ? 1 : 0, spring.snappy);
  }, [selected, progress]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.82 + 0.18 * progress.value }],
  }));
  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.1 * progress.value }],
  }));

  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityLabel={`${name}${inStock ? '' : ', sold out'}`}
      accessibilityState={{ selected, checked: selected }}
      haptic={selected ? undefined : 'selection'}
      scaleTo={0.9}
      onPress={onSelect}
      style={[styles.swatch, { borderColor: colors.border.default, opacity: inStock ? 1 : 0.45 }]}
    >
      <Animated.View style={[styles.dot, dotStyle]}>
        <ColorDot color={color} size={30} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: colors.border.focus }, ringStyle]} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  swatch: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: BORDER, padding: 4 },
  dot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Sits exactly over the swatch's own border (absolute children start inside it).
  ring: {
    position: 'absolute',
    top: -BORDER,
    left: -BORDER,
    right: -BORDER,
    bottom: -BORDER,
    borderRadius: SIZE / 2,
    borderWidth: 2,
  },
});
