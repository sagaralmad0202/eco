import { colorSchemes, type ColorScheme, type ColorTokens } from './colors';
import { elevationSchemes, type Elevation } from './elevation';
import { duration, easing, pressScale, spring, stagger } from './motion';
import { fontFamily, maxFontScale, typography } from './typography';
import { borderWidth, controlHeight, hitSlop, iconSize, layout, opacity, radius, shape, spacing, zIndex } from './tokens';

/** The complete eco theme for one colour scheme. Read it with `useAppTheme()`. */
export type AppTheme = {
  scheme: ColorScheme;
  isDark: boolean;
  colors: ColorTokens;
  elevation: Elevation;
  typography: typeof typography;
  fontFamily: typeof fontFamily;
  maxFontScale: typeof maxFontScale;
  spacing: typeof spacing;
  radius: typeof radius;
  shape: typeof shape;
  layout: typeof layout;
  controlHeight: typeof controlHeight;
  iconSize: typeof iconSize;
  borderWidth: typeof borderWidth;
  opacity: typeof opacity;
  hitSlop: typeof hitSlop;
  zIndex: typeof zIndex;
  motion: {
    duration: typeof duration;
    easing: typeof easing;
    spring: typeof spring;
    pressScale: typeof pressScale;
    stagger: typeof stagger;
  };
};

function createTheme(scheme: ColorScheme): AppTheme {
  return {
    scheme,
    isDark: scheme === 'dark',
    colors: colorSchemes[scheme],
    elevation: elevationSchemes[scheme],
    typography,
    fontFamily,
    maxFontScale,
    spacing,
    radius,
    shape,
    layout,
    controlHeight,
    iconSize,
    borderWidth,
    opacity,
    hitSlop,
    zIndex,
    motion: { duration, easing, spring, pressScale, stagger },
  };
}

export const lightTheme = createTheme('light');
export const darkTheme = createTheme('dark');
export const themes: Record<ColorScheme, AppTheme> = { light: lightTheme, dark: darkTheme };
