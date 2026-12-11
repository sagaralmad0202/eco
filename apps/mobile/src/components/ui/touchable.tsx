import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptic, spring, type HapticKind } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * 'auto' press depth: every control gives way by about the same few points, so a small
 * icon button and a full-width card feel equally "pressed" (a fixed scale would crush the
 * icon or barely move the card).
 */
const AUTO_SHRINK_POINTS = 8;
const AUTO_MIN_SCALE = 0.94;
const AUTO_MAX_SCALE = 0.985;

export type TouchableProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Opacity while pressed, relative to the resting opacity (as in TouchableOpacity). */
  activeOpacity?: number;
  /** Scale while pressed: a `pressScale` token, 1 for none, or 'auto' (size-aware). */
  scaleTo?: number | 'auto';
  /** Haptic fired once the press is confirmed (on release, so scrolling never buzzes). */
  haptic?: HapticKind;
};

/**
 * Drop-in replacement for `TouchableOpacity`: same props, plus a spring press that runs on
 * the UI thread on iOS and Android and honours Reduce Motion. Use it for any tappable
 * surface that isn't an eco `Button`, `IconButton` or `Chip`.
 */
export function Touchable({
  activeOpacity = 0.86,
  scaleTo = 'auto',
  haptic: hapticKind,
  accessibilityRole = 'button',
  onLayout,
  onPressIn,
  onPressOut,
  onPress,
  style,
  children,
  ...props
}: TouchableProps) {
  const progress = useSharedValue(0);
  const width = useSharedValue(0);
  // Like TouchableOpacity, a resting opacity in `style` (e.g. disabled at 0.35) is kept.
  const flatOpacity = StyleSheet.flatten(style)?.opacity;
  const restOpacity = typeof flatOpacity === 'number' ? flatOpacity : 1;
  const fixedScale = scaleTo === 'auto' ? 0 : scaleTo;

  const animatedStyle = useAnimatedStyle(() => {
    const target =
      fixedScale > 0
        ? fixedScale
        : width.value > 0
          ? Math.min(AUTO_MAX_SCALE, Math.max(AUTO_MIN_SCALE, 1 - AUTO_SHRINK_POINTS / width.value))
          : AUTO_MAX_SCALE;
    return {
      opacity: restOpacity * (1 - (1 - activeOpacity) * progress.value),
      transform: [{ scale: 1 - (1 - target) * progress.value }],
    };
  });

  return (
    <AnimatedPressable
      {...props}
      accessibilityRole={accessibilityRole}
      onLayout={(event) => {
        if (scaleTo === 'auto') width.value = event.nativeEvent.layout.width;
        onLayout?.(event);
      }}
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
