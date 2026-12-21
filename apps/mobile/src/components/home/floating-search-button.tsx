import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';

import { PressableScale } from '@/components/ui/pressable';
import { duration, useAppTheme } from '@/theme';

import { gradient } from './gradient';

/**
 * The design's floating search pill (120 × 48), in eco green. It appears once the search field
 * has scrolled away and brings the shopper back to it.
 */
export function FloatingSearchButton({ visible, onPress }: { visible: boolean; onPress: () => void }) {
  const { colors, elevation } = useAppTheme();
  if (!visible) return null;

  return (
    <Animated.View
      entering={FadeIn.duration(duration.fast).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.System)}
      style={styles.wrap}
      pointerEvents="box-none"
    >
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Search clothing"
        onPress={onPress}
        style={[styles.pill, elevation.glow, gradient(colors.promo.start, colors.promo.end, '90deg')]}
      >
        <Ionicons name="search" size={24} color={colors.promo.onPromo} />
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 16, alignItems: 'center' },
  pill: { width: 120, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
