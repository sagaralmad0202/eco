import { Image, type ImageContentFit, type ImageProps as ExpoImageProps } from 'expo-image';
import { StyleSheet, type ImageResizeMode, type ImageSourcePropType, type ImageStyle, type StyleProp } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { duration } from '@/theme';
import { sizedImage } from '@/utils/sized-image';

const FIT: Record<ImageResizeMode, ImageContentFit> = {
  cover: 'cover',
  contain: 'contain',
  stretch: 'fill',
  center: 'scale-down',
  repeat: 'cover',
  none: 'none',
};

type FadeImageProps = Omit<ExpoImageProps, 'source' | 'style' | 'contentFit'> & {
  source: ImageSourcePropType;
  style?: StyleProp<ImageStyle>;
  /** Kept from React Native's Image so existing screens work unchanged; also read from `style`. */
  resizeMode?: ImageResizeMode;
  /**
   * How wide this image is drawn, in points. When set, a Cloudinary URL is swapped for a
   * copy resized to fit (see sizedImage) instead of downloading the full original.
   * Leave it out where the full-size photo is wanted (e.g. the zoomed photo viewer).
   */
  displayWidth?: number;
};

/**
 * Image that fades in once its pixels are ready, on iOS and Android alike. Backed by
 * expo-image, so every photo is kept in a memory + disk cache: scrolling back, reopening
 * a screen or relaunching the app shows it instantly instead of downloading it again.
 * If loading fails the frame stays in place, so callers can still show their fallback.
 */
export function FadeImage({ source, style, resizeMode, displayWidth, ...props }: FadeImageProps) {
  const reduceMotion = useReducedMotion();
  const fit = resizeMode ?? StyleSheet.flatten(style)?.resizeMode ?? 'cover';

  return (
    <Image
      cachePolicy="memory-disk"
      // Product photos are tall (2:3) model shots drawn into square or wider frames.
      // Cropping from the top keeps the model's face in view; only the feet are cut.
      // Pass contentPosition to override (e.g. "center" for fabric close-ups).
      contentPosition="top"
      transition={reduceMotion ? 0 : { duration: duration.normal, timing: 'ease-out' }}
      {...props}
      source={sized(source, displayWidth) as ExpoImageProps['source']}
      style={style}
      contentFit={FIT[fit] ?? 'cover'}
    />
  );
}

function sized(source: ImageSourcePropType, displayWidth?: number): ImageSourcePropType {
  if (!displayWidth || typeof source !== 'object' || Array.isArray(source) || !source?.uri) return source;
  return { ...source, uri: sizedImage(source.uri, displayWidth) };
}
