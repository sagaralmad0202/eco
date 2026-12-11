import { Image, type ImageProps } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { duration, easing } from '@/theme';

const AnimatedImage = Animated.createAnimatedComponent(Image);

/**
 * `Image` that fades in once its pixels are ready, instead of popping in, on iOS and
 * Android alike (Android's own 300 ms fade is turned off so the two match). If loading
 * fails the frame stays visible, so callers can still show their fallback.
 */
export function FadeImage({ onLoad, onError, style, ...props }: ImageProps) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const reveal = () => {
    opacity.value = reduceMotion ? 1 : withTiming(1, { duration: duration.normal, easing: easing.standard });
  };

  return (
    <AnimatedImage
      {...props}
      fadeDuration={0}
      onLoad={(event) => {
        reveal();
        onLoad?.(event);
      }}
      onError={(event) => {
        opacity.value = 1;
        onError?.(event);
      }}
      style={[style, animatedStyle]}
    />
  );
}
