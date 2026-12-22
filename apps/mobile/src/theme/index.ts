/**
 * eco design system — tokens, theme and hooks.
 *
 *   import { useAppTheme, typography, spacing } from '@/theme';
 *
 * Layers: palette (raw ramps) → colors (semantic roles, light/dark) → theme (everything
 * for one scheme) → antd / navigation adapters. Components read roles, never hex values.
 */
export { palette } from './palette';
export { colorSchemes, darkColors, lightColors, type ColorScheme, type ColorTokens, type StatusColors } from './colors';
export {
  familyForWeight,
  font,
  fontFamily,
  isBrandFamily,
  maxFontScale,
  maxFontScaleForSize,
  monoFontFamily,
  typography,
  type BrandFontFamily,
  type FontWeightName,
  type TypographyVariant,
} from './typography';
export { borderWidth, controlHeight, hitSlop, iconSize, layout, opacity, radius, shape, spacing, zIndex } from './tokens';
export { elevationSchemes, type Elevation, type ElevationLevel } from './elevation';
export { duration, easing, pressScale, spring, stagger, type SpringName } from './motion';
export { haptic, haptics, type HapticKind } from './haptics';
export { darkTheme, lightTheme, themes, type AppTheme } from './theme';
export { createAntdTheme } from './antd';
export { createNavigationTheme } from './navigation';
export { contrastGrade, contrastRatio } from './contrast';
export { appFonts } from './fonts';
export type { ThemePreference } from './preference-storage';
export { AppThemeProvider, createThemedStyles, ThemeScope, useAppTheme, useThemePreference } from './provider';
