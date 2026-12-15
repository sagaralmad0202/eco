import { Button } from '@ant-design/react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FIELD_HEIGHT } from '@/components/auth/antd-field';
import { PressableScale } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { font, haptics, pressScale, shape, spacing, useAppTheme } from '@/theme';

/** The fingerprint / Face ID picture in the middle of the screen. */
const KEY_SIZE = 104;
/** Lets the screen finish fading in before the system prompt covers it. */
const PROMPT_DELAY_MS = 350;

/**
 * IRCTC-style fingerprint login. With fingerprint login on, a saved session opens behind this
 * screen each time eco is opened, and again after five minutes away (LOCK_AFTER_BACKGROUND_MS).
 * The system prompt opens by itself; "Login with Touch ID" (Face ID, fingerprint) asks again.
 * It covers every screen, so nothing of the account shows until the fingerprint or face matches.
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
  const { biometric, unlockWithBiometrics, leaveLock } = useAuth();
  const [checking, setChecking] = useState(false);
  const [leaving, setLeaving] = useState<'password' | 'guest' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Guards against a second prompt while one is open (the button and the auto prompt can race).
  const busyRef = useRef(false);

  const { label, kind } = biometric.support;
  const busy = checking || leaving !== null;

  // The same button shapes as the login screen's Sign in and Google buttons.
  const buttons = useMemo(() => {
    const shapeStyle = { borderRadius: shape.input, overflow: 'hidden' as const };
    const text = { ...font('semibold'), fontSize: 16, letterSpacing: 0 };
    return {
      primary: {
        largeRaw: { height: FIELD_HEIGHT },
        wrapperStyle: shapeStyle,
        primaryRawText: text,
        primaryHighlightText: text,
        primaryDisabledRawText: text,
      },
      secondary: {
        largeRaw: { height: FIELD_HEIGHT },
        wrapperStyle: shapeStyle,
        defaultRaw: { backgroundColor: colors.surface.default, borderColor: colors.border.default },
        defaultRawText: { ...text, color: colors.text.primary },
      },
    };
  }, [colors]);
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
      style={[styles.root, { backgroundColor: colors.background.default }]}
      accessibilityViewIsModal
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm },
        ]}
      >
        <View style={styles.topBar} accessible accessibilityLabel="eco">
          <Text maxFontSizeMultiplier={1} style={[styles.wordmark, { color: colors.text.primary }]}>
            eco
          </Text>
        </View>

        <View style={styles.center}>
          <Text variant="headline" align="center" accessibilityRole="header">
            Welcome back
          </Text>
          {biometric.account ? (
            <Text variant="body" tone="secondary" align="center" numberOfLines={1} style={styles.account}>
              {biometric.account}
            </Text>
          ) : null}

          <View
            style={[styles.key, { backgroundColor: colors.surface.sage }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <MaterialCommunityIcons name={icon} size={50} color={colors.icon.primary} />
          </View>

          {message ? (
            <Text variant="bodySmall" tone="danger" align="center" style={styles.message} accessibilityLiveRegion="polite">
              {message}
            </Text>
          ) : null}
        </View>

        <View style={styles.actions}>
          <Button
            type="primary"
            styles={buttons.primary}
            loading={checking}
            disabled={leaving !== null}
            onPress={() => void unlock()}
            accessibilityLabel={`Login with ${label}`}
          >
            <View style={styles.buttonContent}>
              {checking ? null : <MaterialCommunityIcons name={icon} size={22} color={colors.action.onPrimary} />}
              <Text variant="labelLarge" style={{ color: colors.action.onPrimary }}>
                Login with {label}
              </Text>
            </View>
          </Button>
          <Button
            styles={buttons.secondary}
            loading={leaving === 'password'}
            disabled={busy}
            onPress={() => void leave('password')}
            accessibilityLabel="Use password instead"
          >
            Use password instead
          </Button>
          <PressableScale
            scaleTo={pressScale.chip}
            hitSlop={12}
            disabled={busy}
            onPress={() => void leave('guest')}
            accessibilityRole="button"
            accessibilityLabel="Continue as guest"
            style={styles.guest}
          >
            {leaving === 'guest' ? (
              <ActivityIndicator size="small" color={colors.icon.secondary} />
            ) : (
              <Text variant="label" weight="semibold" style={{ color: colors.text.link }}>
                Continue as guest
              </Text>
            )}
          </PressableScale>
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
  content: { flexGrow: 1, paddingHorizontal: spacing['2xl'] },
  // Same height and wordmark as the login screen's top bar.
  topBar: { height: 56, alignItems: 'center', justifyContent: 'center' },
  wordmark: { fontFamily: 'Poppins_700Bold', fontSize: 22, lineHeight: 28, letterSpacing: -0.7 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing['3xl'],
  },
  account: { marginTop: -spacing.xs, maxWidth: '100%' },
  key: {
    width: KEY_SIZE,
    height: KEY_SIZE,
    borderRadius: KEY_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing['3xl'],
    marginBottom: spacing.xs,
  },
  message: { maxWidth: 320 },
  buttonContent: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + spacing.xs },
  actions: { gap: spacing.md, alignItems: 'stretch' },
  guest: { alignSelf: 'center', paddingVertical: spacing.sm, minHeight: 40, justifyContent: 'center' },
});
