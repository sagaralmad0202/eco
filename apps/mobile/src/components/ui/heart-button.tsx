import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { haptics, useAppTheme } from '@/theme';

import { PressableScale } from './pressable';

const SIZES = { sm: { box: 32, icon: 17 }, md: { box: 36, icon: 18 }, lg: { box: 44, icon: 22 } } as const;

export type HeartButtonProps = {
  active: boolean;
  onToggle: () => void;
  /** e.g. "Save Linen Blazer to wishlist". */
  accessibilityLabel: string;
  size?: keyof typeof SIZES;
  /** `glass` floats on product imagery; `plain` sits in headers and rows. */
  variant?: 'glass' | 'plain';
  style?: StyleProp<ViewStyle>;
};

/**
 * Wishlist toggle. Saving pops the heart with a spring, a ring bursts out from it and a
 * toggle haptic confirms; removing settles it back. Used everywhere a product can be
 * saved, so it feels the same app-wide.
 */
export function HeartButton({ active, onToggle, accessibilityLabel, size = 'md', variant = 'glass', style }: HeartButtonProps) {
  const { colors, hitSlop, motion } = useAppTheme();
  const scale = useSharedValue(1);
  const metrics = SIZES[size];
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const burst = useSharedValue(0);
  const burstStyle = useAnimatedStyle(() => ({
    opacity: burst.value === 0 ? 0 : 0.55 * (1 - burst.value),
    transform: [{ scale: 0.55 + 0.75 * burst.value }],
  }));

  const handlePress = () => {
    const saving = !active;
    haptics.toggle(saving);
    scale.value = saving
      ? withSequence(withSpring(1.32, motion.spring.press), withSpring(1, motion.spring.bouncy))
      : withSequence(withSpring(0.82, motion.spring.press), withSpring(1, motion.spring.snappy));
    if (saving) {
      burst.value = 0;
      burst.value = withTiming(1, { duration: motion.duration.slower, easing: motion.easing.enter, reduceMotion: ReduceMotion.System }, () => {
        burst.value = 0;
      });
    }
    onToggle();
  };

  return (
    <PressableScale
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active }}
      hitSlop={metrics.box < 44 ? hitSlop : undefined}
      onPress={handlePress}
      scaleTo={motion.pressScale.icon}
      style={[
        styles.button,
        { width: metrics.box, height: metrics.box, borderRadius: metrics.box / 2 },
        variant === 'glass' && { backgroundColor: active ? colors.status.danger.surface : colors.overlay.glass },
        style,
      ]}>
      <Animated.View
        pointerEvents="none"
        style={[styles.burst, { borderRadius: metrics.box / 2, borderColor: colors.commerce.wishlist }, burstStyle]}
      />
      <Animated.View style={iconStyle}>
        <Ionicons
          name={active ? 'heart' : 'heart-outline'}
          size={metrics.icon}
          color={active ? colors.commerce.wishlist : variant === 'glass' ? colors.icon.secondary : colors.icon.primary}
        />
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  burst: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: 2,
  },
});
