import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  FadeOut,
  FadeOutLeft,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { duration, easing, pressScale, stagger } from '@/theme';

import { PressableScale, type PressableScaleProps } from './pressable';
import { Text, type TextProps } from './text';

type RevealProps = {
  children: ReactNode;
  /** Entrance delay in ms; capped so long lists never feel slow. */
  delay?: number;
  /** Slide out to the left when removed (bag lines, wishlist items). */
  exitLeft?: boolean;
  /** Glide into a new position when items above it are added or removed. */
  layout?: boolean;
  style?: StyleProp<ViewStyle>;
};

const REVEAL_EXITING = FadeOutLeft.duration(duration.fast).easing(easing.exit).reduceMotion(ReduceMotion.System);
/** Siblings close the gap smoothly instead of jumping. */
export const LIST_LAYOUT = LinearTransition.duration(duration.normal).easing(easing.standard).reduceMotion(ReduceMotion.System);

/** Fades content up into place on mount. */
export function Reveal({ children, delay = 0, exitLeft = false, layout = false, style }: RevealProps) {
  const entering = useMemo(
    () =>
      FadeInDown.delay(Math.min(delay, stagger.max))
        .duration(duration.normal)
        .easing(easing.enter)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })
        .reduceMotion(ReduceMotion.System),
    [delay],
  );

  return (
    <Animated.View
      entering={entering}
      exiting={exitLeft ? REVEAL_EXITING : undefined}
      layout={layout ? LIST_LAYOUT : undefined}
      style={style}>
      {children}
    </Animated.View>
  );
}

/** Stagger delay for the nth item of a list or grid (`Reveal` caps it at `stagger.max`). */
export function staggerDelay(index: number, step: number = stagger.step) {
  return index * step;
}

const ROLL_IN_FROM_BELOW = FadeInDown.duration(duration.fast)
  .easing(easing.enter)
  .withInitialValues({ opacity: 0, transform: [{ translateY: 10 }] })
  .reduceMotion(ReduceMotion.System);
const ROLL_IN_FROM_ABOVE = FadeInUp.duration(duration.fast)
  .easing(easing.enter)
  .withInitialValues({ opacity: 0, transform: [{ translateY: -10 }] })
  .reduceMotion(ReduceMotion.System);
const ROLL_OUT = FadeOut.duration(duration.instant).easing(easing.exit).reduceMotion(ReduceMotion.System);

function numericValue(value: string) {
  const parsed = Number(value.replace(/[^\d.-]/g, ''));
  return value.trim() !== '' && Number.isFinite(parsed) ? parsed : null;
}

type RollingTextProps = Omit<TextProps, 'children'> & {
  children: string | number;
  /** Style for the clipping frame (alignment inside a row, etc.). */
  containerStyle?: StyleProp<ViewStyle>;
};

/**
 * Text that rolls to its new value, like an odometer: a larger number arrives from below,
 * a smaller one from above. Use for quantities, prices and totals that change while the
 * shopper watches. The first render doesn't animate.
 */
export function RollingText({ children, containerStyle, ...textProps }: RollingTextProps) {
  const value = String(children);
  const previous = useRef(value);
  const mounted = useRef(false);

  let rising = true;
  if (previous.current !== value) {
    const before = numericValue(previous.current);
    const after = numericValue(value);
    rising = before === null || after === null || after >= before;
  }

  useEffect(() => {
    mounted.current = true;
  }, []);
  useEffect(() => {
    previous.current = value;
  }, [value]);

  return (
    <View style={[styles.rollFrame, containerStyle]}>
      <Animated.View
        key={value}
        entering={mounted.current ? (rising ? ROLL_IN_FROM_BELOW : ROLL_IN_FROM_ABOVE) : undefined}
        exiting={ROLL_OUT}>
        <Text {...textProps}>{value}</Text>
      </Animated.View>
    </View>
  );
}

type FloatProps = {
  children: ReactNode;
  /** How far it drifts, in points. Keep it small: decoration, not a distraction. */
  distance?: number;
  /** One full up-and-down cycle, in ms. */
  period?: number;
  style?: StyleProp<ViewStyle>;
};

/** A slow, gentle drift for hero illustrations, so a screen feels alive. Holds still under Reduce Motion. */
export function Float({ children, distance = 5, period = 5200, style }: FloatProps) {
  const drift = useSharedValue(0);
  useEffect(() => {
    const half = { duration: period / 2, easing: Easing.inOut(Easing.sin) };
    drift.value = withRepeat(withSequence(withTiming(1, half), withTiming(0, half)), -1, false, undefined, ReduceMotion.System);
  }, [drift, period]);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -distance * drift.value }] }));
  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

type MotionPressableProps = PressableScaleProps & { pressedScale?: number };

/** @deprecated Use `PressableScale` from `@/components/ui/pressable`. */
export function MotionPressable({ pressedScale = pressScale.subtle, ...props }: MotionPressableProps) {
  return <PressableScale accessibilityRole="none" scaleTo={pressedScale} {...props} />;
}

const styles = StyleSheet.create({
  rollFrame: { overflow: 'hidden' },
});
