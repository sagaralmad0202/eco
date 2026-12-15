import { Button, Form, Icon, Toast } from '@ant-design/react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AntdField, FIELD_HEIGHT } from '@/components/auth/antd-field';
import { AuthCheckbox, OAuthPrivacyNote } from '@/components/auth/AuthUI';
import { ForgotPasswordModal } from '@/components/auth/ForgotPasswordModal';
import { IconButton } from '@/components/ui/icon-button';
import { PressableScale } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useGoogleAuth } from '@/hooks/use-google-auth';
import { useNativeGoogleAuth } from '@/hooks/use-native-google-auth';
import { font, haptics, pressScale, shape, spacing, stagger, typography, useAppTheme } from '@/theme';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LAYOUT = LinearTransition.springify().damping(22).stiffness(220).reduceMotion(ReduceMotion.System);

/** Height of the top bar (back button + wordmark). */
const TOP_BAR_HEIGHT = 56;
/** The illustration grows up to HERO_MAX; below HERO_MIN it's dropped rather than squeezed. */
const HERO_MAX = 184;
const HERO_MIN = 100;
/**
 * First-frame estimate of the title → footer block without its rhythm spacing (423 pt at the
 * default text size). The block is measured straight after; this only keeps the first frame right.
 * 236 pt is fixed (fields, buttons, label gaps); the rest is text lines, which follow the phone's
 * text size up to each role's cap.
 */
function estimateContent(fontScale: number, tickBox: boolean) {
  const line = (height: number, cap: number) => height * Math.min(fontScale, cap);
  // title · subtitle · two field labels · "Forgot password?" · divider · privacy note (2 lines) · footer
  const base = 236 + line(36, 1.2) + line(20, 2) + line(40, 2) + line(20, 1.5) + line(17, 2) + line(34, 2) + line(20, 2);
  // The "Enable fingerprint" tick box shares the "Forgot password?" row and is a little taller.
  return tickBox ? base + 4 : base;
}

/**
 * Vertical rhythm. `REGULAR` is the DESIGN.md §5 spec. `COMPACT` takes over only when the regular
 * rhythm can't fit the screen (iPhone SE and mini, smaller Android phones, larger text sizes).
 */
type Rhythm = {
  /** Space above and below the scroll content. */
  padTop: number;
  padBottom: number;
  /** Between groups: illustration → title → form → Sign in → divider, and note → footer. */
  group: number;
  /** Email field → password field. */
  fieldGap: number;
  /** Password field → "Forgot password?". */
  forgot: number;
  /** Divider → Google button. */
  divider: number;
  /** Google button → privacy note. */
  note: number;
};

const REGULAR: Rhythm = {
  padTop: spacing.lg,
  padBottom: spacing['2xl'],
  group: spacing['2xl'] + spacing.xs,
  fieldGap: spacing.xl,
  forgot: spacing.md,
  divider: spacing.xl,
  note: spacing.md,
};

const COMPACT: Rhythm = {
  padTop: spacing.sm,
  padBottom: spacing.lg,
  group: spacing.xl,
  fieldGap: spacing.lg,
  forgot: spacing.sm,
  divider: spacing.lg,
  note: spacing.sm,
};

/**
 * Only when even `COMPACT` can't fit without the illustration (the smallest Android phones, larger
 * text sizes). Tighter gaps; nothing is hidden.
 */
const TIGHT: Rhythm = {
  padTop: spacing.xs,
  padBottom: spacing.sm,
  group: spacing.md,
  fieldGap: spacing.md,
  forgot: spacing.xs,
  divider: spacing.md,
  note: spacing.sm,
};

/** Rhythm spacing inside the measured title → footer block. */
function innerSpacing(rhythm: Rhythm) {
  // Four group gaps (title → form → Sign in → divider, note → footer) plus the tighter ones.
  return rhythm.group * 4 + rhythm.fieldGap + rhythm.forgot + rhythm.divider + rhythm.note;
}

/**
 * Picks the rhythm and illustration height that fit the space this phone really has: the screen
 * minus the status bar, notch or Dynamic Island, home indicator or Android navigation bar, at the
 * user's text size. Preference: regular rhythm with the illustration, compact rhythm with the
 * illustration, then no illustration (regular, compact, then tight). If even tight doesn't fit,
 * the screen scrolls.
 */
function fitToScreen(viewport: number, content: number, heroCap: number) {
  const totalHeight = (rhythm: Rhythm) => content + innerSpacing(rhythm) + rhythm.padTop + rhythm.padBottom;
  for (const rhythm of [REGULAR, COMPACT]) {
    const room = viewport - totalHeight(rhythm) - rhythm.group;
    if (room >= HERO_MIN) return { rhythm, heroHeight: Math.floor(Math.min(room, heroCap)) };
  }
  const fits = [REGULAR, COMPACT, TIGHT].find((rhythm) => totalHeight(rhythm) <= viewport);
  return { rhythm: fits ?? TIGHT, heroHeight: 0 };
}

/** Scrolls to the end once the keyboard padding has been laid out. */
function scrollToEndSoon(scroll: RefObject<ScrollView | null>) {
  setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 100);
}

/** "fingerprint" → "Fingerprint"; "Face ID" stays as it is. */
function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Each block rises in after the one before it. */
function rise(step: number) {
  return FadeInDown.duration(420)
    .delay(120 + step * stagger.step * 1.5)
    .withInitialValues({ transform: [{ translateY: 14 }] })
    .reduceMotion(ReduceMotion.System);
}

type LoginValues = { email: string; password: string };

export default function LoginScreen() {
  const router = useRouter();
  // `signedOut` is set by Profile's Sign out, so the fingerprint prompt doesn't open straight away.
  const params = useLocalSearchParams<{ email?: string; signedOut?: string }>();
  const { colors, isDark } = useAppTheme();
  const { height: windowHeight, width: windowWidth, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const { login, biometric, loginWithBiometrics, enableBiometric } = useAuth();
  // IRCTC-style "Enable fingerprint" tick box: shown while fingerprint login isn't set up on this phone.
  const offerFingerprint = biometric.support.available && !biometric.account;
  const { isGoogleLoading, signInWithGoogle: signInWithWebGoogle } = useGoogleAuth();
  const nativeGoogle = useNativeGoogleAuth();
  const googleLoading = nativeGoogle.isLoading || isGoogleLoading;

  // Ant Design form: owns field values, validation rules and per-field error messages.
  const [form] = Form.useForm<LoginValues>();
  const email: string = Form.useWatch('email', form) ?? '';
  const password: string = Form.useWatch('password', form) ?? '';

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [enableFingerprint, setEnableFingerprint] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  // Refs, because keyboard and layout callbacks can run before the next render.
  const keyboardVisibleRef = useRef(false);
  const focusedFieldRef = useRef<keyof LoginValues | null>(null);

  /**
   * Real sizes, measured while the keyboard is down: the space under the top bar, and the
   * title → footer block (which grows with the user's text size). Keyed, so a new window or
   * text size is measured afresh. Until then, estimates: the window height is the full screen on
   * iOS and on edge-to-edge Android, so taking off the safe areas and the top bar is exact.
   */
  const viewportKey = `${Math.round(windowWidth)}x${Math.round(windowHeight)}`;
  // The tick box appears once biometrics are checked (just after mount), so it's part of the key.
  const contentKey = `${Math.round(windowWidth)}@${fontScale}${offerFingerprint ? '+tick' : ''}`;
  const [viewport, setViewport] = useState({ key: '', height: 0 });
  const [content, setContent] = useState({ key: '', height: 0 });
  const contentMeasured = content.key === contentKey;
  const { rhythm, heroHeight } = fitToScreen(
    viewport.key === viewportKey ? viewport.height : windowHeight - insets.top - insets.bottom - TOP_BAR_HEIGHT,
    contentMeasured ? content.height : estimateContent(fontScale, offerFingerprint),
    Math.min(HERO_MAX, windowWidth * 0.44),
  );

  // The illustration folds away while typing, so the fields and the Sign in button stay in view.
  // With a larger text size the estimate is rougher, so it waits for the measurement rather than
  // flashing in and straight back out.
  const showHero = heroHeight > 0 && !keyboardVisible && (contentMeasured || fontScale <= 1);
  const busy = isSubmitting || googleLoading || biometricBusy || succeeded;
  // Fingerprint registered (a saved fingerprint / Face ID sign-in): the main button reads "Login
  // with Finger ID" instead of "Sign in", until a password is typed, or another account's email.
  const typedEmail = email.trim().toLowerCase();
  const biometricMode =
    biometric.canSignIn &&
    !succeeded &&
    password.length === 0 &&
    (typedEmail === '' || typedEmail === biometric.account);
  const emailLooksValid = EMAIL_PATTERN.test(email.trim());

  useEffect(() => {
    if (params.email) form.setFieldsValue({ email: params.email });
  }, [form, params.email]);

  // With a saved fingerprint / Face ID sign-in, the email is filled in for anyone who'd rather type the password.
  useEffect(() => {
    if (!params.email && biometric.canSignIn && biometric.account && !form.getFieldValue('email')) {
      form.setFieldsValue({ email: biometric.account });
    }
  }, [form, params.email, biometric.canSignIn, biometric.account]);

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
        keyboardVisibleRef.current = true;
        setKeyboardVisible(true);
      }),
      Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
        keyboardVisibleRef.current = false;
        setKeyboardVisible(false);
      }),
      // On short phones the Sign in button ends up under the keyboard. Once the view has made
      // room for it, scroll the button back into view while the password is being typed.
      Keyboard.addListener('keyboardDidShow', () => {
        if (focusedFieldRef.current === 'password') scrollToEndSoon(scrollRef);
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  /** Space under the top bar. The keyboard makes the view shorter, so only full-height layouts count. */
  const onViewportLayout = (event: LayoutChangeEvent) => {
    if (keyboardVisibleRef.current) return;
    const { height } = event.nativeEvent.layout;
    setViewport((current) => (current.key === viewportKey && current.height >= height ? current : { key: viewportKey, height }));
  };

  /**
   * The title → footer block, measured once per text size and stored without its rhythm spacing,
   * so switching rhythm can't feed back into the measurement (and errors shown later don't move things).
   */
  const onContentLayout = (event: LayoutChangeEvent) => {
    if (keyboardVisibleRef.current) return;
    const height = event.nativeEvent.layout.height - innerSpacing(rhythm);
    setContent((current) => (current.key === contentKey ? current : { key: contentKey, height }));
  };

  // The illustration drifts gently, so the screen feels alive without demanding attention.
  const drift = useSharedValue(0);
  useEffect(() => {
    drift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 2600, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
      undefined,
      ReduceMotion.System,
    );
  }, [drift]);
  const driftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * drift.value }] }));

  /**
   * antd Form / Form.Item / Button overrides from eco tokens. antd RN lays a form out as a
   * grouped list; we strip that chrome so each field is a label + outlined input (antd's vertical form).
   */
  const antd = useMemo(() => {
    const buttonShape = { borderRadius: shape.input, overflow: 'hidden' as const };
    const buttonText = { ...font('semibold'), fontSize: 16, letterSpacing: 0 };
    return {
      form: {
        List: { backgroundColor: 'transparent' },
        Body: { borderTopWidth: 0, backgroundColor: 'transparent' },
        BodyBottomLine: { height: 0 },
      },
      field: {
        Item: { paddingLeft: 0, backgroundColor: 'transparent' },
        Line: { paddingRight: 0, paddingVertical: 0, minHeight: 0, borderBottomWidth: 0 },
        formItemLabel: { minWidth: 0, paddingTop: 0, marginBottom: spacing.sm },
        formItemLabelText: { ...typography.label, color: colors.text.primary },
        error: { ...typography.caption, color: colors.status.danger.text, marginTop: spacing.xs },
      },
      primaryButton: {
        largeRaw: { height: FIELD_HEIGHT },
        wrapperStyle: buttonShape,
        primaryRawText: buttonText,
        primaryHighlightText: buttonText,
        primaryDisabledRawText: buttonText,
      },
      secondaryButton: {
        largeRaw: { height: FIELD_HEIGHT },
        wrapperStyle: buttonShape,
        defaultRaw: { backgroundColor: colors.surface.default, borderColor: colors.border.default },
      },
    };
  }, [colors]);

  const focusField = (name: keyof LoginValues) => {
    (form.getFieldInstance(name) as { focus?: () => void } | undefined)?.focus?.();
  };

  /** Show a server error under a field, the way Ant Design reports validation errors. */
  const failOnField = (name: keyof LoginValues, message: string) => {
    haptics.error();
    form.setFields([{ name, errors: [message] }]);
  };

  const handleSubmit = async () => {
    if (busy) return;

    let values: LoginValues;
    try {
      values = await form.validateFields();
    } catch (error) {
      haptics.error();
      const first = (error as { errorFields?: { name: (keyof LoginValues)[] }[] }).errorFields?.[0]?.name?.[0];
      if (first) focusField(first);
      return;
    }

    Keyboard.dismiss();
    setIsSubmitting(true);
    try {
      const result = await login(values.email.trim().toLowerCase(), values.password);
      if (result.success) {
        haptics.success();
        setSucceeded(true);
        const turnOn = offerFingerprint && enableFingerprint;
        // Let the success state register before leaving the screen.
        setTimeout(() => {
          router.replace('/profile');
          if (turnOn) void turnOnFingerprint();
        }, 550);
      } else {
        failOnField('password', result.error || 'Email or password is incorrect. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    Keyboard.dismiss();

    const finish = (ok: boolean, error?: string | null) => {
      if (ok) {
        haptics.success();
        router.replace('/profile');
        if (offerFingerprint && enableFingerprint) void turnOnFingerprint();
      } else if (error) {
        haptics.error();
        Toast.fail(error, 2.5);
      }
    };

    if (Platform.OS === 'web') {
      const web = await signInWithWebGoogle();
      return finish(web.success, web.error);
    }
    const native = await nativeGoogle.signInWithGoogle();
    if (native.success) return finish(true);
    if (!native.available) {
      const fallback = await signInWithWebGoogle();
      return finish(fallback.success, fallback.error);
    }
    finish(false, native.error);
  };

  /** "Enable fingerprint" was ticked: one fingerprint or face to confirm, then fingerprint login is on. */
  const turnOnFingerprint = async () => {
    const label = sentenceCase(biometric.support.label);
    const result = await enableBiometric();
    if (result.success) Toast.success(`${label} sign-in is on`, 2);
    else if (result.error) Toast.fail(result.error, 2.5);
    else Toast.info(`${label} sign-in wasn't turned on. You can turn it on in Profile.`, 2.5);
  };

  const handleBiometric = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setBiometricBusy(true);
    const result = await loginWithBiometrics();
    setBiometricBusy(false);

    if (result.success) {
      haptics.success();
      setSucceeded(true);
      setTimeout(() => router.replace('/profile'), 550);
      return;
    }
    if (result.cancelled) return;
    if (result.error) {
      haptics.error();
      Toast.fail(result.error, 3);
    }
    if (result.usePassword) focusField(form.getFieldValue('email') ? 'password' : 'email');
  };

  // With a saved sign-in, the fingerprint / Face ID prompt opens as the screen appears (after its
  // transition), each time it's opened. Not straight after signing out, though.
  useFocusEffect(
    useCallback(() => {
      if (!biometric.canSignIn || params.signedOut) return;
      const timer = setTimeout(() => void handleBiometric(), 450);
      return () => clearTimeout(timer);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit, when it becomes possible
    }, [biometric.canSignIn, params.signedOut]),
  );

  // This screen stays mounted (it's a hidden tab). Once a sign-in has gone through, leaving it
  // resets it: no stuck "Signed in" button, and no password left in the field after signing out.
  useFocusEffect(
    useCallback(() => {
      if (!succeeded) return;
      return () => {
        setSucceeded(false);
        setEnableFingerprint(false);
        form.setFieldsValue({ password: '' });
      };
    }, [succeeded, form]),
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={[styles.root, { backgroundColor: colors.background.default }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView edges={['top', 'bottom']} style={styles.flex}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <IconButton icon="arrow-back" accessibilityLabel="Go back" variant="tonal" haptic="light" onPress={goBack} />
          <View style={styles.wordmark} accessible accessibilityLabel="eco">
            <Text maxFontSizeMultiplier={1} style={[styles.wordmarkText, { color: colors.text.primary }]}>eco</Text>
          </View>
          <View style={styles.topBarSpacer} />
        </View>

        {/* "padding" on Android too: the app draws edge-to-edge there, so the window no longer
            resizes for the keyboard and the fields would sit under it. */}
        <KeyboardAvoidingView behavior="padding" style={styles.flex}>
          <ScrollView
            ref={scrollRef}
            onLayout={onViewportLayout}
            contentContainerStyle={[
              styles.scroll,
              { paddingTop: rhythm.padTop, paddingBottom: rhythm.padBottom },
              keyboardVisible && styles.scrollKeyboard,
            ]}
            keyboardShouldPersistTaps="handled"
            // Interactive dismissal is iOS-only; on Android dragging the form dismisses the keyboard.
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}>
            <View style={styles.column}>
              {/* Hero: sized to the room left on this phone; folds away while typing so the form stays in view */}
              {showHero ? (
                <Animated.View
                  entering={FadeIn.duration(360).reduceMotion(ReduceMotion.System)}
                  exiting={FadeOut.duration(160).reduceMotion(ReduceMotion.System)}
                  style={[
                    styles.hero,
                    { height: heroHeight, marginBottom: rhythm.group, backgroundColor: colors.surface.sage },
                  ]}>
                  <View style={[styles.heroGlow, { backgroundColor: colors.surface.sand }]} />
                  <Animated.View style={[styles.flex, driftStyle]}>
                    <Image
                      source={require('@/assets/images/signin-hero.png')}
                      style={styles.heroArt}
                      resizeMode="contain"
                      accessible={false}
                    />
                  </Animated.View>
                </Animated.View>
              ) : null}

              {/* Measured to size the hero and pick the rhythm (see fitToScreen) */}
              <View onLayout={onContentLayout}>
                <Animated.View layout={LAYOUT} entering={rise(0)} style={{ marginBottom: rhythm.group }}>
                  <Text variant="display" accessibilityRole="header" maxFontSizeMultiplier={1.2}>
                    Welcome back
                  </Text>
                  <Text variant="body" tone="secondary" style={styles.subtitle}>
                    Sign in to your eco account to continue.
                  </Text>
                </Animated.View>

                <Animated.View layout={LAYOUT} entering={rise(1)} style={{ marginBottom: rhythm.group }}>
                  <Form<LoginValues>
                    form={form}
                    name="login"
                    layout="vertical"
                    requiredMark={false}
                    disabled={busy}
                    validateTrigger={false}
                    initialValues={{ email: params.email ?? '', password: '' }}
                    // Typing in a field clears the error it was showing.
                    onValuesChange={(changed) =>
                      form.setFields(Object.keys(changed).map((name) => ({ name: name as keyof LoginValues, errors: [] })))
                    }
                    styles={antd.form}>
                    <Form.Item
                      name="email"
                      label="Email"
                      styles={antd.field}
                      style={{ marginBottom: rhythm.fieldGap }}
                      rules={[
                        { required: true, whitespace: true, message: 'Enter your email address.' },
                        { pattern: EMAIL_PATTERN, message: 'That email address doesn’t look right.' },
                      ]}>
                      <AntdField
                        placeholder="you@example.com"
                        prefix={<Icon name="mail" size={18} color={colors.icon.tertiary} />}
                        suffix={
                          emailLooksValid ? <Icon name="check-circle" size={18} color={colors.status.success.text} /> : null
                        }
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        textContentType="emailAddress"
                        returnKeyType="next"
                        submitBehavior="submit"
                        onSubmitEditing={() => focusField('password')}
                        onFocus={() => {
                          focusedFieldRef.current = 'email';
                        }}
                        onBlur={() => {
                          if (focusedFieldRef.current === 'email') focusedFieldRef.current = null;
                        }}
                        accessibilityLabel="Email"
                      />
                    </Form.Item>

                    <Form.Item
                      name="password"
                      label="Password"
                      styles={antd.field}
                      rules={[{ required: true, message: 'Enter your password.' }]}>
                      <AntdField
                        type={passwordVisible ? 'text' : 'password'}
                        placeholder="Enter your password"
                        prefix={<Icon name="lock" size={18} color={colors.icon.tertiary} />}
                        suffix={
                          <Pressable
                            hitSlop={14}
                            accessibilityRole="button"
                            accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
                            onPress={() => {
                              haptics.selection();
                              setPasswordVisible((v) => !v);
                            }}>
                            <Icon name={passwordVisible ? 'eye' : 'eye-invisible'} size={18} color={colors.icon.tertiary} />
                          </Pressable>
                        }
                        autoComplete="current-password"
                        textContentType="password"
                        returnKeyType="go"
                        onSubmitEditing={handleSubmit}
                        onFocus={() => {
                          focusedFieldRef.current = 'password';
                          // Coming from the email field the keyboard is already up, so no keyboard event follows.
                          if (keyboardVisibleRef.current) scrollToEndSoon(scrollRef);
                        }}
                        onBlur={() => {
                          if (focusedFieldRef.current === 'password') focusedFieldRef.current = null;
                        }}
                        accessibilityLabel="Password"
                      />
                    </Form.Item>
                  </Form>

                  <View style={[styles.forgotRow, { marginTop: rhythm.forgot }]}>
                    {offerFingerprint ? (
                      <View style={styles.flex}>
                        <AuthCheckbox
                          checked={enableFingerprint}
                          onChange={setEnableFingerprint}
                          label={`Enable ${biometric.support.label}`}
                          accessibilityLabel={`Enable ${biometric.support.label} sign-in`}
                        />
                      </View>
                    ) : null}
                    <PressableScale
                      scaleTo={pressScale.chip}
                      hitSlop={12}
                      style={styles.forgot}
                      accessibilityLabel="Forgot password?"
                      onPress={() => {
                        Keyboard.dismiss();
                        setForgotOpen(true);
                      }}>
                      <Text variant="label" weight="semibold" style={{ color: colors.text.link }}>
                        Forgot password?
                      </Text>
                    </PressableScale>
                  </View>
                </Animated.View>

                <Animated.View layout={LAYOUT} entering={rise(2)} style={{ marginBottom: rhythm.group }}>
                  {biometricMode ? (
                    <Button
                      type="primary"
                      loading={biometricBusy}
                      disabled={isSubmitting || googleLoading}
                      styles={antd.primaryButton}
                      onPress={() => {
                        haptics.light();
                        void handleBiometric();
                      }}
                      accessibilityLabel={`Login with ${biometric.support.label}`}>
                      <View style={styles.googleContent}>
                        {biometricBusy ? null : (
                          <MaterialCommunityIcons
                            name={biometric.support.kind === 'face' ? 'face-recognition' : 'fingerprint'}
                            size={22}
                            color={colors.action.onPrimary}
                          />
                        )}
                        <Text variant="labelLarge" style={{ color: colors.action.onPrimary }}>
                          Login with {biometric.support.label}
                        </Text>
                      </View>
                    </Button>
                  ) : (
                    <Button
                      type="primary"
                      loading={isSubmitting}
                      disabled={googleLoading || succeeded}
                      styles={antd.primaryButton}
                      onPress={() => {
                        haptics.light();
                        handleSubmit();
                      }}
                      accessibilityLabel={succeeded ? 'Signed in' : 'Sign in'}>
                      {succeeded ? 'Signed in' : isSubmitting ? 'Signing in…' : 'Sign in'}
                    </Button>
                  )}
                </Animated.View>

                {!keyboardVisible ? (
                  <Animated.View
                    entering={rise(3)}
                    exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}>
                    <View
                      style={[styles.divider, { marginBottom: rhythm.divider }]}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants">
                      <View style={[styles.rule, { backgroundColor: colors.border.subtle }]} />
                      <Text variant="caption" tone="tertiary" style={styles.dividerLabel}>
                        or continue with
                      </Text>
                      <View style={[styles.rule, { backgroundColor: colors.border.subtle }]} />
                    </View>

                    <Button
                      loading={googleLoading}
                      disabled={isSubmitting || succeeded}
                      styles={antd.secondaryButton}
                      onPress={handleGoogle}
                      accessibilityLabel="Continue with Google">
                      <View style={styles.googleContent}>
                        {googleLoading ? null : (
                          <Image source={require('@/assets/images/google-g.png')} style={styles.googleIcon} accessible={false} />
                        )}
                        <Text variant="label" weight="semibold">
                          Google
                        </Text>
                      </View>
                    </Button>
                    <OAuthPrivacyNote style={[styles.oauthNote, { marginTop: rhythm.note }]} />

                    <View style={[styles.footer, { marginTop: rhythm.group }]}>
                      <Text variant="body" tone="secondary">
                        New to eco?
                      </Text>
                      <PressableScale
                        scaleTo={pressScale.chip}
                        hitSlop={12}
                        accessibilityLabel="Create an account"
                        onPress={() => router.push({ pathname: '/signup', params: { email: email.trim() } })}>
                        <Text variant="label" weight="semibold" style={{ color: colors.text.link }}>
                          Create an account
                        </Text>
                      </PressableScale>
                    </View>
                  </Animated.View>
                ) : null}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <ForgotPasswordModal visible={forgotOpen} initialEmail={email.trim()} onClose={() => setForgotOpen(false)} />
    </View>
  );
}

/**
 * Spacing follows a 4-pt grid with an 8-pt rhythm (regular / compact, see `REGULAR` and `COMPACT`):
 *   24 screen gutters · 28 / 20 between groups (hero → heading → form → CTA → divider, note → footer)
 *   8 title → subtitle · 8 label → input · 20 / 16 between fields · 12 / 8 field → "Forgot password"
 *   20 / 16 divider → Google · 12 / 8 Google → privacy note
 */
const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },

  topBar: {
    height: TOP_BAR_HEIGHT,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // Same width as the back button (IconButton md, 40), so the wordmark sits in the true centre.
  topBarSpacer: { width: 40 },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wordmarkText: { fontFamily: 'Poppins_700Bold', fontSize: 22, lineHeight: 28, letterSpacing: -0.7 },

  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing['2xl'],
  },
  scrollKeyboard: { justifyContent: 'flex-start' },
  column: { width: '100%', maxWidth: 420, alignSelf: 'center' },

  hero: { borderRadius: shape.sheet, overflow: 'hidden' },
  heroGlow: { position: 'absolute', width: 200, height: 200, borderRadius: 100, top: -70, right: -40, opacity: 0.8 },
  heroArt: { width: '100%', height: '100%' },

  subtitle: { marginTop: spacing.sm },

  // "Enable fingerprint" (when offered) on the left, "Forgot password?" on the right.
  forgotRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.md },
  forgot: { paddingVertical: spacing['2xs'] },


  divider: { flexDirection: 'row', alignItems: 'center' },
  dividerLabel: { marginHorizontal: spacing.md },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  googleContent: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + spacing.xs },
  oauthNote: { paddingHorizontal: spacing.sm },
  googleIcon: { width: 20, height: 20 },

  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },
});
