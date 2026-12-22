import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

/** The HiFashion kit's 24pt line icons (1pt strokes) as tintable images, so they match the design's own artwork. */
const ICONS = {
  menu: require('@/assets/images/kit/menu.png'),
  search: require('@/assets/images/kit/search.png'),
  bag: require('@/assets/images/kit/bag.png'),
  'arrow-left': require('@/assets/images/kit/arrow-left.png'),
  'arrow-right': require('@/assets/images/kit/arrow-right.png'),
  'chevron-down': require('@/assets/images/kit/chevron-down.png'),
  'chevron-up': require('@/assets/images/kit/chevron-up.png'),
  'chevron-right': require('@/assets/images/kit/chevron-right.png'),
  plus: require('@/assets/images/kit/plus.png'),
  minus: require('@/assets/images/kit/minus.png'),
  close: require('@/assets/images/kit/close.png'),
  check: require('@/assets/images/kit/check.png'),
  heart: require('@/assets/images/kit/heart.png'),
  'heart-filled': require('@/assets/images/kit/heart-filled.png'),
  share: require('@/assets/images/kit/share.png'),
  resize: require('@/assets/images/kit/resize.png'),
  truck: require('@/assets/images/kit/truck.png'),
  tag: require('@/assets/images/kit/tag.png'),
  refresh: require('@/assets/images/kit/refresh.png'),
  'no-bleach': require('@/assets/images/kit/no-bleach.png'),
  'no-tumble-dry': require('@/assets/images/kit/no-tumble-dry.png'),
  'no-wash': require('@/assets/images/kit/no-wash.png'),
  'iron-low': require('@/assets/images/kit/iron-low.png'),
  voucher: require('@/assets/images/kit/voucher.png'),
  door: require('@/assets/images/kit/door.png'),
  play: require('@/assets/images/kit/play.png'),
} as const;

export type KitIconName = keyof typeof ICONS;

export function KitIcon({ name, size = 24, color, style }: { name: KitIconName; size?: number; color: string; style?: StyleProp<ImageStyle> }) {
  return <Image source={ICONS[name]} tintColor={color} contentFit="contain" accessible={false} style={[{ width: size, height: size }, style]} />;
}
