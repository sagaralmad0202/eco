import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { radius as radii, useAppTheme } from '@/theme';

/** One pulse per skeleton, shared by every bone in it, so they breathe in step. */
const PulseContext = createContext<SharedValue<number> | null>(null);

type SkeletonProps = {
  children: ReactNode;
  /** Read by screen readers instead of the shapes, e.g. "Loading your orders". */
  label: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A loading placeholder shaped like the content it stands in for. Cards and surfaces
 * inside stay solid; only the `Bone` shapes pulse, together and slowly, so the page reads
 * as "on its way" rather than flickering. Reduce Motion holds them still. Screen readers
 * hear one busy label, not the shapes.
 */
export function Skeleton({ children, label, style }: SkeletonProps) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 750, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
      undefined,
      ReduceMotion.System,
    );
  }, [pulse]);

  return (
    <PulseContext.Provider value={pulse}>
      <View accessible accessibilityLabel={label} accessibilityState={{ busy: true }} style={style}>
        {children}
      </View>
    </PulseContext.Provider>
  );
}

type BoneProps = {
  width?: DimensionValue;
  height: DimensionValue;
  /** Corner radius; defaults to a small rounding like a line of text. */
  radius?: number;
  /** A circle (avatars, swatches) or capsule (buttons, badges). */
  round?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** One placeholder shape. Size it to the text or image it replaces. */
export function Bone({ width = '100%', height, radius = radii.xs, round = false, style }: BoneProps) {
  const { colors } = useAppTheme();
  const pulse = useContext(PulseContext);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: pulse ? 1 - 0.45 * pulse.value : 1 }));

  return (
    <Animated.View
      style={[
        { width, height, borderRadius: round ? radii.full : radius, backgroundColor: colors.skeleton.base },
        style,
        animatedStyle,
      ]}
    />
  );
}

type ProductCardSkeletonProps = {
  width: DimensionValue;
  /** Photo frame: 1 for square grid cards, 3/4 for portrait carousel cards. */
  imageAspectRatio?: number;
  cardRadius: number;
  style?: StyleProp<ViewStyle>;
};

/** Placeholder for a product card: photo, swatches, name, then price and the Add button. */
export function ProductCardSkeleton({ width, imageAspectRatio = 1, cardRadius, style }: ProductCardSkeletonProps) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        {
          width,
          borderRadius: cardRadius,
          borderWidth: 1,
          borderColor: colors.border.default,
          backgroundColor: colors.surface.default,
          overflow: 'hidden',
        },
        style,
      ]}>
      <Bone width="100%" height="auto" radius={0} style={{ aspectRatio: imageAspectRatio }} />
      <View style={{ paddingHorizontal: 12, paddingTop: 14, gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          <Bone width={10} height={10} round />
          <Bone width={10} height={10} round />
        </View>
        <Bone width="78%" height={14} />
        <Bone width="48%" height={12} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12 }}>
        <Bone width={56} height={16} />
        <Bone width={64} height={34} round />
      </View>
    </View>
  );
}
