import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { BiometricLock } from '@/components/auth/BiometricLock';
import { NotificationBanner } from '@/components/notifications/notification-banner';
import { KeyboardSafeInsets } from '@/components/ui/keyboard-safe-insets';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { CartProvider } from '@/context/cart-context';
import { NotificationsProvider } from '@/context/notifications-context';
import { AppThemeProvider, appFonts, useThemePreference } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  // Poppins + the antd icon font load before first paint, so text never reflows.
  const [fontsLoaded, fontError] = useFonts(appFonts);

  if (!fontsLoaded && !fontError) return null;

  return (
    <AppThemeProvider>
      <AuthProvider>
        <CartProvider>
          <NotificationsProvider>
            <SplashGate />
            <AnimatedSplashOverlay />
            <KeyboardSafeInsets>
              <LockableApp />
            </KeyboardSafeInsets>
          </NotificationsProvider>
        </CartProvider>
      </AuthProvider>
    </AppThemeProvider>
  );
}

/** How long the splash may wait for the saved-session check before it goes anyway. */
const SPLASH_MAX_WAIT_MS = 3000;

/**
 * Hides the native splash once the saved appearance is known (no light→dark flash) and the
 * fingerprint-login check has run (a saved account never shows before its fingerprint screen).
 */
function SplashGate() {
  const { isReady } = useThemePreference();
  const { lockReady } = useAuth();
  const [waitedEnough, setWaitedEnough] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setWaitedEnough(true), SPLASH_MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isReady && (lockReady || waitedEnough)) SplashScreen.hideAsync().catch(() => {});
  }, [isReady, lockReady, waitedEnough]);

  return null;
}

/**
 * The app, with the fingerprint screen over it while fingerprint login is waiting. Screen readers
 * can't reach the screens underneath meanwhile.
 */
function LockableApp() {
  const { locked } = useAuth();

  return (
    <>
      <View
        style={styles.app}
        importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
        aria-hidden={locked}
      >
        <AppTabs />
      </View>
      {locked ? null : <NotificationBanner />}
      <BiometricLock />
    </>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
});
