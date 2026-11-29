import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from 'expo-router';

import type { AppTheme } from './theme';

/**
 * React Navigation theme: colours for navigators and Poppins for headers and tab labels.
 * Each weight maps to its own face with `fontWeight: 'normal'` so nothing is synthesised.
 */
export function createNavigationTheme(theme: AppTheme): NavigationTheme {
  const { colors, fontFamily, isDark } = theme;
  const base = isDark ? DarkTheme : DefaultTheme;

  return {
    ...base,
    dark: isDark,
    colors: {
      ...base.colors,
      primary: colors.action.primary,
      background: colors.background.default,
      card: colors.surface.default,
      text: colors.text.primary,
      border: colors.border.subtle,
      notification: colors.status.danger.solid,
    },
    fonts: {
      regular: { fontFamily: fontFamily.regular, fontWeight: 'normal' },
      medium: { fontFamily: fontFamily.medium, fontWeight: 'normal' },
      bold: { fontFamily: fontFamily.semibold, fontWeight: 'normal' },
      heavy: { fontFamily: fontFamily.bold, fontWeight: 'normal' },
    },
  };
}
