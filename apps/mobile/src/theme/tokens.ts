import { StyleSheet } from 'react-native';

/** 4-pt spacing scale. Use for padding, margins and gaps. */
export const spacing = {
  none: 0,
  '2xs': 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
  '6xl': 64,
} as const;

/** Corner radii. */
export const radius = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  full: 999,
} as const;

/**
 * Component shapes. Controls are capsules (iOS 26 / Material 3 Expressive), containers
 * use generous continuous corners, and imagery sits one step tighter than its card.
 */
export const shape = {
  button: radius.full,
  chip: radius.full,
  badge: radius.full,
  input: 14,
  card: radius.xl,
  cardImage: radius.lg,
  tile: radius.lg,
  sheet: 28,
  dialog: radius['2xl'],
  thumbnail: radius.md,
} as const;

/** Page-level rhythm shared by every screen. */
export const layout = {
  /** Horizontal page padding. */
  gutter: spacing.lg,
  /** Gap between product cards in grids and carousels. */
  gridGap: spacing.md,
  /** Vertical gap between home/shop sections. */
  sectionGap: 28,
  /** Content is centred and capped on tablets and web. */
  maxContentWidth: 720,
  /** Apple HIG 44pt / Material 48dp minimum touch target. */
  minTouchTarget: 44,
  headerHeight: 52,
} as const;

/** Control heights. */
export const controlHeight = {
  sm: 34,
  md: 44,
  lg: 52,
} as const;

export const iconSize = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 22,
  xl: 28,
} as const;

export const borderWidth = {
  hairline: StyleSheet.hairlineWidth,
  thin: 1,
  thick: 1.5,
  focus: 2,
} as const;

export const opacity = {
  disabled: 0.45,
  pressed: 0.82,
  muted: 0.64,
} as const;

/** Expands small icon buttons to the minimum touch target. */
export const hitSlop = { top: 8, bottom: 8, left: 8, right: 8 } as const;

export const zIndex = {
  base: 0,
  raised: 10,
  sticky: 100,
  overlay: 900,
  modal: 1000,
  toast: 1999,
} as const;
