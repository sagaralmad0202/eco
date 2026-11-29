import { Easing, ReduceMotion, type WithSpringConfig } from 'react-native-reanimated';

/**
 * Motion tokens. Durations and curves follow Material 3; springs are tuned for touch:
 * quick to respond, settled within ~250ms, no wobble on functional UI. Every config
 * honours the OS "Reduce motion" setting.
 */
export const duration = {
  instant: 90,
  fast: 160,
  normal: 240,
  slow: 360,
  slower: 520,
} as const;

export const easing = {
  /** Most UI transitions. */
  standard: Easing.bezier(0.2, 0, 0, 1),
  /** Elements entering the screen. */
  enter: Easing.bezier(0.05, 0.7, 0.1, 1),
  /** Elements leaving the screen. */
  exit: Easing.bezier(0.3, 0, 0.8, 0.15),
} as const;

const springs = {
  /** Finger down: immediate, no overshoot. */
  press: { damping: 22, stiffness: 420, mass: 0.35, overshootClamping: true },
  /** Finger up: back to rest. */
  release: { damping: 18, stiffness: 360, mass: 0.4, overshootClamping: true },
  /** Selection indicators, toggles, segmented controls. */
  snappy: { damping: 20, stiffness: 300, mass: 0.6 },
  /** Larger layout moves and sheets. */
  gentle: { damping: 20, stiffness: 170, mass: 0.9 },
  /** Delight moments only: wishlist heart, add-to-bag badge. */
  bouncy: { damping: 9, stiffness: 260, mass: 0.6 },
} satisfies Record<string, WithSpringConfig>;

export type SpringName = keyof typeof springs;

export const spring = Object.fromEntries(
  Object.entries(springs).map(([name, config]) => [name, { ...config, reduceMotion: ReduceMotion.System }]),
) as Record<SpringName, WithSpringConfig>;

/** How far things shrink while pressed. */
export const pressScale = {
  subtle: 0.985,
  card: 0.975,
  button: 0.965,
  chip: 0.94,
  icon: 0.88,
} as const;

/** Stagger step for list reveals; capped so long lists never feel slow. */
export const stagger = {
  step: 40,
  max: 160,
} as const;
