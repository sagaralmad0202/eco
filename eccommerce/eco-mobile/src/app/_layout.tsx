import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { AuthProvider } from '@/context/auth-context';
import { CartProvider } from '@/context/cart-context';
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
          <SplashGate />
          <AnimatedSplashOverlay />
          <AppTabs />
        </CartProvider>
      </AuthProvider>
    </AppThemeProvider>
  );
}

/** Hides the native splash once the saved appearance is known (no light→dark flash). */
function SplashGate() {
  const { isReady } = useThemePreference();

  useEffect(() => {
    if (isReady) SplashScreen.hideAsync().catch(() => {});
  }, [isReady]);

  return null;
}
