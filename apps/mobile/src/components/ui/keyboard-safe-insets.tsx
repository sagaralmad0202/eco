import { useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { initialWindowMetrics, SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

/** Taller than any Android navigation bar (about 48) and shorter than any on-screen keyboard. */
const MAX_NAVIGATION_BAR = 100;

/**
 * Keeps the Android keyboard out of `useSafeAreaInsets().bottom` for everything inside.
 *
 * With a translucent status bar the window's insets are rebuilt with the keyboard counted as
 * the navigation bar, so while typing `insets.bottom` becomes the keyboard's height. Fixed
 * bottom bars and the tab bar pad by that inset and would grow to fill the screen. Making room
 * for the keyboard is KeyboardAvoidingView's job, so here the last real inset is kept instead.
 */
export function KeyboardSafeInsets({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const hasKeyboard = Platform.OS === 'android' && insets.bottom > MAX_NAVIGATION_BAR;
  const [resting, setResting] = useState(() => (hasKeyboard ? Math.min(initialWindowMetrics?.insets.bottom ?? 0, MAX_NAVIGATION_BAR) : insets.bottom));
  if (!hasKeyboard && resting !== insets.bottom) setResting(insets.bottom);

  return (
    <SafeAreaInsetsContext.Provider value={hasKeyboard ? { ...insets, bottom: resting } : insets}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
}
