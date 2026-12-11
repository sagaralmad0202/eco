/**
 * Legacy theme constants, now derived from the eco design system in `@/theme`.
 * Kept so older screens keep working; new code should use `useAppTheme()` instead.
 */

import '@/global.css';

import { Platform } from 'react-native';

import { darkColors, fontFamily, layout, lightColors, monoFontFamily, type ColorTokens } from '@/theme';

function legacyColors(colors: ColorTokens) {
  return {
    text: colors.text.primary,
    background: colors.background.canvas,
    backgroundElement: colors.surface.default,
    backgroundSelected: colors.surface.selected,
    textSecondary: colors.text.secondary,
  };
}

export const Colors = {
  light: legacyColors(lightColors),
  dark: legacyColors(darkColors),
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = {
  sans: fontFamily.regular,
  sansMedium: fontFamily.medium,
  sansSemiBold: fontFamily.semibold,
  sansBold: fontFamily.bold,
  serif: Platform.select({ ios: 'ui-serif', web: 'var(--font-serif)', default: 'serif' }) ?? 'serif',
  rounded: fontFamily.medium,
  mono: monoFontFamily,
} as const;

/** @deprecated Use `spacing` from `@/theme`. */
export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = layout.maxContentWidth;
