import { Button, Form, Icon, Toast } from '@ant-design/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { AntdField, FIELD_HEIGHT } from '@/components/auth/antd-field';
import { OAuthPrivacyNote } from '@/components/auth/AuthUI';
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
  const params = useLocalSearchParams<{ email?: string }>();
  const { colors, isDark } = useAppTheme();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const isCompact = windowHeight < 780;
  const heroHeight = Math.round(Math.min(isCompact ? 148 : 184, windowWidth * 0.44));

  const { login } = useAuth();
  const { isGoogleLoading, signInWithGoogle: signInWithWebGoogle } = useGoogleAuth();
  const nativeGoogle = useNativeGoogleAuth();
  const googleLoading = nativeGoogle.isLoading || isGoogleLoading;

  // Ant Design form: owns field values, validation rules and per-field error messages.
  const [form] = Form.useForm<LoginValues>();
  const email: string = Form.useWatch('email', form) ?? '';

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // Below ~700pt (iPhone SE) the illustration would push the form under the fold.
  const showHero = !keyboardVisible && windowHeight >= 700;
  const busy = isSubmitting || googleLoading || succeeded;
  const emailLooksValid = EMAIL_PATTERN.test(email.trim());

  useEffect(() => {
    if (params.email) form.setFieldsValue({ email: params.email });
  }, [form, params.email]);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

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
        // Let the success state register before leaving the screen.
        setTimeout(() => router.replace('/profile'), 550);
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

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
          <ScrollView
            contentContainerStyle={[styles.scroll, keyboardVisible && styles.scrollKeyboard]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}>
            <View style={styles.column}>
              {/* Hero — folds away while typing (and on short screens) so the form stays in view */}
              {showHero ? (
                <Animated.View
                  entering={FadeIn.duration(360).reduceMotion(ReduceMotion.System)}
                  exiting={FadeOut.duration(160).reduceMotion(ReduceMotion.System)}
                  style={[styles.hero, { height: heroHeight, backgroundColor: colors.surface.sage }]}>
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

              <Animated.View layout={LAYOUT} entering={rise(0)} style={styles.heading}>
                <Text variant="display" accessibilityRole="header" maxFontSizeMultiplier={1.2}>
                  Welcome back
                </Text>
                <Text variant="body" tone="secondary" style={styles.subtitle}>
                  Sign in to your eco account to continue.
                </Text>
              </Animated.View>

              <Animated.View layout={LAYOUT} entering={rise(1)} style={styles.formBlock}>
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
                    style={styles.fieldGap}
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
                      accessibilityLabel="Password"
                    />
                  </Form.Item>
                </Form>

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
              </Animated.View>

              <Animated.View layout={LAYOUT} entering={rise(2)} style={styles.primaryBlock}>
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
              </Animated.View>

              {!keyboardVisible ? (
                <Animated.View
                  entering={rise(3)}
                  exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
                  style={styles.altBlock}>
                  <View style={styles.divider} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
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
                  <OAuthPrivacyNote style={styles.oauthNote} />

                  <View style={styles.footer}>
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
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <ForgotPasswordModal visible={forgotOpen} initialEmail={email.trim()} onClose={() => setForgotOpen(false)} />
    </View>
  );
}

/**
 * Spacing follows a 4-pt grid with an 8-pt rhythm:
 *   24 screen gutters · 28 hero → heading · 8 title → subtitle · 28 heading → form
 *   8 label → input · 20 between fields · 12 field → "Forgot password" · 28 → primary CTA
 *   28 CTA → divider · 20 divider → Google · 28 → footer
 */
const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },

  topBar: {
    height: 56,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBarSpacer: { width: 44 },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wordmarkText: { fontFamily: 'Poppins_700Bold', fontSize: 22, lineHeight: 28, letterSpacing: -0.7 },

  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing['2xl'],
    paddingTop: spacing.lg,
    paddingBottom: spacing['2xl'],
  },
  scrollKeyboard: { justifyContent: 'flex-start', paddingTop: spacing.lg },
  column: { width: '100%', maxWidth: 420, alignSelf: 'center' },

  hero: { borderRadius: shape.sheet, overflow: 'hidden', marginBottom: spacing['2xl'] + spacing.xs },
  heroGlow: { position: 'absolute', width: 200, height: 200, borderRadius: 100, top: -70, right: -40, opacity: 0.8 },
  heroArt: { width: '100%', height: '100%' },

  heading: { marginBottom: spacing['2xl'] + spacing.xs },
  subtitle: { marginTop: spacing.sm },

  formBlock: { marginBottom: spacing['2xl'] + spacing.xs },
  fieldGap: { marginBottom: spacing.xl },
  forgot: { alignSelf: 'flex-end', marginTop: spacing.md, paddingVertical: spacing['2xs'] },

  primaryBlock: { marginBottom: spacing['2xl'] + spacing.xs },

  altBlock: {},
  divider: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xl },
  dividerLabel: { marginHorizontal: spacing.md },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  googleContent: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + spacing.xs },
  oauthNote: { marginTop: spacing.md, paddingHorizontal: spacing.sm },
  googleIcon: { width: 20, height: 20 },

  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing['2xl'] + spacing.xs,
  },
});
