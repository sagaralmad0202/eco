import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptic, pressScale, spring, type HapticKind } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Scale while pressed — use `pressScale` tokens (subtle, card, button, icon). */
  scaleTo?: number;
  /** Opacity while pressed. 1 keeps imagery crisp; buttons use ~0.9. */
  pressedOpacity?: number;
  /** Haptic fired once the press is confirmed (on release, so scrolling never buzzes). */
  haptic?: HapticKind;
};

/**
 * The tactile press used across eco: springs down on touch, back on release, honours
 * Reduce Motion, and can confirm with a haptic. Runs entirely on the UI thread.
 */
export function PressableScale({
  scaleTo = pressScale.button,
  pressedOpacity = 1,
  haptic: hapticKind,
  accessibilityRole = 'button',
  onPressIn,
  onPressOut,
  onPress,
  style,
  children,
  ...props
}: PressableScaleProps) {
  const progress = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => {
    const transform = [{ scale: 1 - (1 - scaleTo) * progress.value }];
    // Only own `opacity` when fading, so a caller's static opacity (e.g. disabled) still applies.
    return pressedOpacity < 1 ? { transform, opacity: 1 - (1 - pressedOpacity) * progress.value } : { transform };
  });

  return (
    <AnimatedPressable
      {...props}
      accessibilityRole={accessibilityRole}
      onPressIn={(event) => {
        progress.value = withSpring(1, spring.press);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        progress.value = withSpring(0, spring.release);
        onPressOut?.(event);
      }}
      onPress={
        onPress
          ? (event) => {
              if (hapticKind) haptic(hapticKind);
              onPress(event);
            }
          : undefined
      }
      style={[style, animatedStyle]}>
      {children}
    </AnimatedPressable>
  );
}
