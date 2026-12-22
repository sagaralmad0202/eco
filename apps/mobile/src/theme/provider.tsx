import { Provider as AntdProvider } from '@ant-design/react-native';
import { ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { createAntdTheme } from './antd';
import type { ColorScheme } from './colors';
import { createNavigationTheme } from './navigation';
import { readThemePreference, writeThemePreference, type ThemePreference } from './preference-storage';
import { lightTheme, themes, type AppTheme } from './theme';

type ThemeContextValue = {
  theme: AppTheme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** False until the saved appearance has been read (keep the splash up until then). */
  isReady: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Pushes the choice down to the OS layer so native UI (keyboard, alerts, pickers) and any
 * code reading `useColorScheme()` directly agree with the app.
 */
function applyAppearanceOverride(preference: ThemePreference) {
  if (Platform.OS === 'web') return;
  try {
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  } catch {
    // Older runtimes without overrides still follow the app theme via context.
  }
}

/**
 * Root of the design system: resolves light/dark from the user's Appearance setting,
 * then provides the eco theme to our components, Ant Design and React Navigation.
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let active = true;
    readThemePreference().then((stored) => {
      if (!active) return;
      if (stored && stored !== 'system') {
        applyAppearanceOverride(stored);
        setPreferenceState(stored);
      }
      setIsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    applyAppearanceOverride(next);
    setPreferenceState(next);
    void writeThemePreference(next);
  }, []);

  const scheme: ColorScheme = preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;
  const theme = themes[scheme];

  useEffect(() => {
    // Root view colour shows behind screen transitions and the keyboard; keep it on-theme.
    SystemUI.setBackgroundColorAsync(theme.colors.background.default).catch(() => {});
  }, [theme]);

  const antdTheme = useMemo(() => createAntdTheme(theme), [theme]);
  const navigationTheme = useMemo(() => createNavigationTheme(theme), [theme]);
  const value = useMemo(
    () => ({ theme, preference, setPreference, isReady }),
    [theme, preference, setPreference, isReady],
  );

  return (
    <ThemeContext value={value}>
      <NavigationThemeProvider value={navigationTheme}>
        <AntdProvider theme={antdTheme}>
          <StatusBar style={theme.isDark ? 'light' : 'dark'} />
          {children}
        </AntdProvider>
      </NavigationThemeProvider>
    </ThemeContext>
  );
}

/** Draws its children in one colour scheme whatever the app's setting (e.g. a page that is always dark). */
export function ThemeScope({ scheme, children }: { scheme: ColorScheme; children: ReactNode }) {
  const context = use(ThemeContext);
  const value = useMemo(
    () => ({ preference: 'system' as const, setPreference: () => {}, isReady: true, ...context, theme: themes[scheme] }),
    [context, scheme],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

/** The active eco theme: colours, typography, spacing, elevation, motion. */
export function useAppTheme(): AppTheme {
  return use(ThemeContext)?.theme ?? lightTheme;
}

/** The user's Appearance setting (System / Light / Dark). */
export function useThemePreference() {
  const context = use(ThemeContext);
  return {
    preference: context?.preference ?? 'system',
    setPreference: context?.setPreference ?? (() => {}),
    scheme: context?.theme.scheme ?? 'light',
    isReady: context?.isReady ?? true,
  };
}

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Theme-aware StyleSheet. Styles are created once per colour scheme and cached:
 *
 *   const useStyles = createThemedStyles((t) => ({
 *     card: { backgroundColor: t.colors.surface.default, borderRadius: t.shape.card },
 *   }));
 *   // in a component
 *   const styles = useStyles();
 */
export function createThemedStyles<T extends NamedStyles<T>>(factory: (theme: AppTheme) => T) {
  const cache = new Map<AppTheme, T>();
  return function useThemedStyles(): T {
    const theme = useAppTheme();
    let styles = cache.get(theme);
    if (!styles) {
      styles = StyleSheet.create(factory(theme)) as T;
      cache.set(theme, styles);
    }
    return styles;
  };
}
