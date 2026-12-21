import type { ViewStyle } from 'react-native';

import type { ColorScheme } from './colors';

/**
 * Elevation as layered `boxShadow` (one tight contact shadow + one soft ambient one),
 * which renders the same on iOS, Android (9+) and web. In dark mode depth comes mostly
 * from lighter surfaces, so shadows are darker and do less work.
 */
/**
 * `tile` and `glow` carry a faint eco-green tint: product tiles and campaign cards on Home.
 */
export type ElevationLevel = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'bar' | 'tile' | 'glow' | 'card';
export type Elevation = Record<ElevationLevel, Pick<ViewStyle, 'boxShadow'>>;

type Layer = { y: number; blur: number; alpha: number; spread?: number };

function shadow(rgb: string, layers: Layer[]): Pick<ViewStyle, 'boxShadow'> {
  return {
    boxShadow: layers.map(({ y, blur, alpha, spread = 0 }) => ({
      offsetX: 0,
      offsetY: y,
      blurRadius: blur,
      spreadDistance: spread,
      color: `rgba(${rgb}, ${alpha})`,
    })),
  };
}

const INK = '17, 17, 17';
const BLACK = '0, 0, 0';
/** palette.green[600] as rgb. */
const ECO_GREEN = '2, 123, 76';
/** Store-front cards (spec: 0/8, blur 16, rgba(34, 120, 80, 0.12)). */
const STORE_GREEN = '34, 120, 80';

const light: Elevation = {
  none: {},
  xs: shadow(INK, [{ y: 1, blur: 2, alpha: 0.05 }]),
  sm: shadow(INK, [{ y: 1, blur: 2, alpha: 0.04 }, { y: 2, blur: 8, alpha: 0.05 }]),
  md: shadow(INK, [{ y: 2, blur: 4, alpha: 0.04 }, { y: 8, blur: 24, alpha: 0.08 }]),
  lg: shadow(INK, [{ y: 4, blur: 8, alpha: 0.05 }, { y: 16, blur: 40, alpha: 0.12 }]),
  xl: shadow(INK, [{ y: 8, blur: 16, alpha: 0.06 }, { y: 24, blur: 64, alpha: 0.16 }]),
  /** Sticky bottom bars (add to bag, pay) casting upward. */
  bar: shadow(INK, [{ y: -1, blur: 0, alpha: 0.04 }, { y: -6, blur: 20, alpha: 0.06 }]),
  tile: shadow(ECO_GREEN, [{ y: 8, blur: 16, alpha: 0.1 }]),
  glow: shadow(ECO_GREEN, [{ y: 4, blur: 16, alpha: 0.35 }]),
  card: shadow(STORE_GREEN, [{ y: 8, blur: 16, alpha: 0.12 }]),
};

const dark: Elevation = {
  none: {},
  xs: shadow(BLACK, [{ y: 1, blur: 2, alpha: 0.3 }]),
  sm: shadow(BLACK, [{ y: 1, blur: 3, alpha: 0.28 }, { y: 2, blur: 8, alpha: 0.24 }]),
  md: shadow(BLACK, [{ y: 2, blur: 6, alpha: 0.3 }, { y: 10, blur: 24, alpha: 0.36 }]),
  lg: shadow(BLACK, [{ y: 4, blur: 10, alpha: 0.34 }, { y: 18, blur: 44, alpha: 0.44 }]),
  xl: shadow(BLACK, [{ y: 8, blur: 18, alpha: 0.38 }, { y: 28, blur: 70, alpha: 0.5 }]),
  bar: shadow(BLACK, [{ y: -1, blur: 0, alpha: 0.4 }, { y: -6, blur: 20, alpha: 0.32 }]),
  tile: shadow(BLACK, [{ y: 2, blur: 6, alpha: 0.3 }, { y: 10, blur: 24, alpha: 0.3 }]),
  glow: shadow(BLACK, [{ y: 4, blur: 16, alpha: 0.45 }]),
  card: shadow(BLACK, [{ y: 8, blur: 16, alpha: 0.35 }]),
};

export const elevationSchemes: Record<ColorScheme, Elevation> = { light, dark };
