import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthIntro, KitButton, KitOr } from '@/components/auth/kit-auth';
import { EcoLogo, headingFace, useEditorialLayout, useKitHeaderBar } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { haptics, useAppTheme } from '@/theme';

/** Same as the Sign in form's column (kit-form-screen). */
const MAX_FORM_WIDTH = 480;
/** Lets the screen finish fading in before the system prompt covers it. */
const PROMPT_DELAY_MS = 350;

/**
 * IRCTC-style fingerprint login. With fingerprint login on, a saved session opens behind this
 * screen each time eco is opened, and again after five minutes away (LOCK_AFTER_BACKGROUND_MS).
 * The system prompt opens by itself; "Login with Touch ID" (Face ID, fingerprint) asks again.
 * It covers every screen, so nothing of the account shows until the fingerprint or face matches:
 * the header carries only the logo, as its menu, search and bag would lead past the lock.
 * Drawn like the kit's Sign in (Figma 973:15591), with everything at the same heights.
 *
 * "Use password instead" and "Continue as guest" sign out, keeping the session for fingerprint
 * sign-in on the login screen (the same as Sign out with fingerprint login on).
 */
export function BiometricLock() {
  const { locked } = useAuth();
  return locked ? <LockScreen /> : null;
}

function LockScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const { height } = useWindowDimensions();
  // All three ways in stay in view: on a short screen the space above and around the picture gives way.
  const topGap = s(height < s(640) ? 40 : 97);
  const bar = useKitHeaderBar();
  const pictureHeight = Math.min(s(262), Math.max(110, height - insets.top - insets.bottom - topGap - s(378)));
  const { sheet, body, price } = colors.editorial;
  const { biometric, unlockWithBiometrics, leaveLock } = useAuth();
  const [checking, setChecking] = useState(false);
  const [leaving, setLeaving] = useState<'password' | 'guest' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Guards against a second prompt while one is open (the button and the auto prompt can race).
  const busyRef = useRef(false);

  const { label, kind } = biometric.support;
  const busy = checking || leaving !== null;

  const icon = kind === 'face' ? 'face-recognition' : 'fingerprint';

  const leave = async (to: 'password' | 'guest') => {
    if (busyRef.current) return;
    busyRef.current = true;
    setLeaving(to);
    setMessage(null);
    // Opened behind this screen, so the login page is already there when it lifts. `signedOut`
    // keeps the login page from opening the prompt again straight away.
    if (to === 'password') router.push({ pathname: '/login', params: { signedOut: '1' } });
    await leaveLock();
  };

  const unlock = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setChecking(true);
    setMessage(null);
    const result = await unlockWithBiometrics();
    busyRef.current = false;
    setChecking(false);

    if (result.success) {
      haptics.success();
      return;
    }
    if (result.cancelled) return;
    // "Use password" in the system prompt.
    if (result.usePassword && !result.error) {
      void leave('password');
      return;
    }
    haptics.error();
    setMessage(result.error ?? null);
  };

  // The AppState listener outlives renders: it calls the latest `unlock` through this.
  const unlockRef = useRef(unlock);
  useEffect(() => {
    unlockRef.current = unlock;
  });

  // Open the prompt as the screen appears, and again when eco comes back from the background
  // while still locked. Not after "inactive": Face ID's own prompt passes through that state.
  useEffect(() => {
    const timer =
      AppState.currentState === 'active' ? setTimeout(() => void unlockRef.current(), PROMPT_DELAY_MS) : undefined;
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next) => {
      if (previous === 'background' && next === 'active') {
        setTimeout(() => void unlockRef.current(), PROMPT_DELAY_MS);
      }
      previous = next;
    });
    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  // Android back leaves eco (to the background) rather than revealing the screen underneath.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => subscription.remove();
  }, []);

  return (
    <Animated.View
      entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(160).reduceMotion(ReduceMotion.System)}
      style={[styles.root, { backgroundColor: sheet }]}
      accessibilityViewIsModal
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View accessible accessibilityLabel="eco" style={{ backgroundColor: sheet, paddingTop: bar.top }}>
        <View style={[styles.center, { height: bar.height }]}>
          <EcoLogo />
        </View>
      </View>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingTop: topGap, paddingHorizontal: gutter, paddingBottom: s(24) + insets.bottom }}
      >
        <View style={styles.column}>
          <AuthIntro title="Welcome back">{biometric.account ?? 'Sign in to carry on where you left off'}</AuthIntro>

          <View style={[styles.center, { minHeight: pictureHeight, gap: s(12) }]}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <MaterialCommunityIcons name={icon} size={s(72)} color={body} />
            </View>
            {message ? (
              <Text accessibilityLiveRegion="polite" style={[headingFace, styles.message, { color: colors.status.danger.text, fontSize: fs(14), lineHeight: fs(22) }]}>{message}</Text>
            ) : null}
          </View>

          <View style={{ gap: s(15) }}>
            <KitButton label={`Login with ${label}`} icon={icon} busy={checking} disabled={leaving !== null} onPress={() => void unlock()} />
            <KitOr />
            <KitButton outline label="Use password instead" busy={leaving === 'password'} disabled={busy} onPress={() => void leave('password')} />
          </View>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Continue as guest"
            accessibilityState={{ disabled: busy, busy: leaving === 'guest' }}
            activeOpacity={0.6}
            disabled={busy}
            onPress={() => void leave('guest')}
            style={[styles.guest, { marginTop: s(15), paddingHorizontal: s(16) }]}
          >
            {leaving === 'guest' ? (
              <ActivityIndicator size="small" color={price} />
            ) : (
              <Text style={[headingFace, { color: price, fontSize: fs(14), lineHeight: fs(24) }]}>Continue as guest</Text>
            )}
          </Touchable>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    elevation: 1000,
  },
  column: { width: '100%', maxWidth: MAX_FORM_WIDTH, alignSelf: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  message: { textAlign: 'center', maxWidth: 320 },
  guest: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', minHeight: 44 },
});
