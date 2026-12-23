import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Touchable } from '@/components/ui/touchable';
import { duration, easing, spring, useAppTheme } from '@/theme';

import { KitIcon } from './kit-icon';

/** The kit's wishlist heart, in the corner of a product photo: an accent outline, filled once saved. Saving pops it and sends out a ring. */
export function KitHeart({ saved, name, onPress, size }: { saved: boolean; name: string; onPress: () => void; size: number }) {
  const { colors } = useAppTheme();
  const scale = useSharedValue(1);
  const ring = useSharedValue(1);
  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - ring.value), transform: [{ scale: 0.5 + ring.value }] }));
  const press = () => {
    scale.value = withSequence(withSpring(saved ? 0.82 : 1.32, spring.press), withSpring(1, saved ? spring.snappy : spring.bouncy));
    if (!saved) ring.value = withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: duration.slower, easing: easing.enter }));
    onPress();
  };
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={`${saved ? 'Remove' : 'Save'} ${name} ${saved ? 'from' : 'to'} wishlist`}
      activeOpacity={0.6}
      onPress={press}
      style={styles.heart}
    >
      <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: colors.editorial.accent }, ringStyle]} />
      <Animated.View style={heartStyle}>
        <KitIcon name={saved ? 'heart-filled' : 'heart'} size={size} color={colors.editorial.accent} />
      </Animated.View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', width: 32, height: 32, borderRadius: 16, borderWidth: 1.5 },
  heart: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
