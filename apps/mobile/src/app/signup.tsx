import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type TextStyle,
} from 'react-native';
import { Text, TextInput } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { font, typography, useAppTheme } from '@/theme';
import { useAuth } from '@/context/auth-context';
import { useGoogleAuth } from '@/hooks/use-google-auth';
import { useNativeGoogleAuth } from '@/hooks/use-native-google-auth';
import {
  AuthCheckbox,
  AuthError,
  AuthField,
  GoogleButton,
  OAuthPrivacyNote,
} from '@/components/auth/AuthUI';

/**
 * The screen fits on one page, without scrolling, by picking how much room each part gets.
 * `REGULAR` and `COMPACT` are the original roomy and short-phone layouts. On phones with less room
 * the layout tightens step by step (spacing first, then a smaller title, then no subtitle, and on the
 * smallest phones 44 pt fields and buttons). Every size here is used both to lay the screen out and
 * to work out its height.
 */
type Density = {
  /** Largest illustration; 0 = this density never shows one. */
  heroMax: number;
  heroRadius: number;
  /** Space above the title when there's no illustration, clearing the floating back button and eco pill. */
  padTopNoHero: number;
  padBottom: number;
  headingTop: number;
  headingBottom: number;
  title: TextStyle;
  /** Title line height, and how far it may grow with the phone's text size. */
  titleLine: number;
  titleScaleCap: number;
  showSubtitle: boolean;
  showPasswordHelper: boolean;
  formGap: number;
  fieldHeight: number;
  consentsTop: number;
  consentsGap: number;
  buttonTop: number;
  buttonHeight: number;
  buttonRadius: number;
  dividerTop: number;
  dividerBottom: number;
  googleHeight: number;
  googleRadius: number;
  noteTop: number;
  footerTop: number;
};

const REGULAR: Density = {
  heroMax: 184, heroRadius: 24, padTopNoHero: 60, padBottom: 12, headingTop: 16, headingBottom: 16,
  title: typography.display, titleLine: 36, titleScaleCap: 1.2, showSubtitle: true, showPasswordHelper: true,
  formGap: 10, fieldHeight: 48, consentsTop: 2, consentsGap: 6, buttonTop: 4, buttonHeight: 52, buttonRadius: 15,
  dividerTop: 14, dividerBottom: 11, googleHeight: 50, googleRadius: 15, noteTop: 10, footerTop: 16,
};

const COMPACT: Density = {
  heroMax: 148, heroRadius: 22, padTopNoHero: 60, padBottom: 6, headingTop: 12, headingBottom: 12,
  title: typography.headline, titleLine: 32, titleScaleCap: 1.2, showSubtitle: true, showPasswordHelper: false,
  formGap: 7, fieldHeight: 48, consentsTop: 2, consentsGap: 6, buttonTop: 2, buttonHeight: 48, buttonRadius: 14,
  dividerTop: 10, dividerBottom: 8, googleHeight: 46, googleRadius: 14, noteTop: 10, footerTop: 10,
};

/** Compact with the spacing pulled in, for phones just short of room for compact. */
const SNUG: Density = {
  ...COMPACT, heroMax: 0, padTopNoHero: 54, padBottom: 4, headingTop: 0, headingBottom: 8,
  consentsTop: 0, consentsGap: 0, dividerTop: 5, dividerBottom: 5, noteTop: 5, footerTop: 5,
};
const SNUG_SMALL_TITLE: Density = { ...SNUG, title: typography.titleLarge, titleLine: 28, titleScaleCap: 1.4 };
const SNUG_NO_SUBTITLE: Density = { ...SNUG_SMALL_TITLE, showSubtitle: false };
/** The smallest phones: 44 pt fields and buttons, still the minimum touch target. */
const TIGHT: Density = { ...SNUG_NO_SUBTITLE, fieldHeight: 44, buttonHeight: 44, googleHeight: 44 };

/** Roomiest first. Only the first two show the illustration. */
const LEVELS: { density: Density; hero: boolean }[] = [
  { density: REGULAR, hero: true },
  { density: COMPACT, hero: true },
  { density: REGULAR, hero: false },
  { density: COMPACT, hero: false },
  { density: SNUG, hero: false },
  { density: SNUG_SMALL_TITLE, hero: false },
  { density: SNUG_NO_SUBTITLE, hero: false },
  { density: TIGHT, hero: false },
];

/** Scroll padding above the illustration. */
const HERO_TOP_PADDING = 2;
/** Below this the illustration is left out rather than squeezed. */
const HERO_MIN = 100;

/** Height of everything that depends on the density, at the phone's text size. */
function densityHeight(d: Density, fontScale: number) {
  const line = (height: number, cap: number) => height * Math.min(fontScale, cap);
  return (
    d.headingTop + line(d.titleLine, d.titleScaleCap) + (d.showSubtitle ? 5 + line(19, 2) : 0) + d.headingBottom +
    // Six form children (four fields, consents, button) have five gaps between them.
    d.formGap * 5 + d.fieldHeight * 4 + (d.showPasswordHelper ? 3 + line(17, 2) : 0) +
    d.consentsTop + d.consentsGap + d.buttonTop + d.buttonHeight +
    d.dividerTop + d.dividerBottom + d.googleHeight + d.noteTop + d.footerTop + d.padBottom
  );
}

/**
 * Picks the roomiest layout that fits the usable height, given the height of everything else
 * (field labels, checkboxes, divider label, note and footer). If even the tightest doesn't fit
 * (the smallest Android phones, very large text), the screen scrolls rather than cut anything.
 */
function fitSignUp(usable: number, rest: number, fontScale: number) {
  for (const { density, hero } of LEVELS) {
    const content = rest + densityHeight(density, fontScale);
    if (hero) {
      const room = usable - content - HERO_TOP_PADDING;
      if (room >= HERO_MIN) return { density, heroHeight: Math.floor(Math.min(room, density.heroMax)) };
    } else if (content + density.padTopNoHero <= usable) {
      return { density, heroHeight: 0 };
    }
  }
  return { density: TIGHT, heroHeight: 0 };
}

/**
 * First-frame estimate of "everything else" (measured straight after): 223 pt at the default text
 * size on phones up to ~420 pt wide, where the marketing consent wraps to two lines, and 205 pt on
 * wider phones. Most of it is text, which follows the phone's text size.
 */
function estimateRest(width: number, fontScale: number) {
  const textLines = (width >= 430 ? 172 : 190) * Math.min(fontScale, 2);
  return 33 + textLines;
}

export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth, fontScale } = useWindowDimensions();
  // The window height is the full screen on iOS and on edge-to-edge Android, so this is exact.
  const usableHeight = windowHeight - insets.top - insets.bottom;

  /**
   * "Everything else" (see fitSignUp) is measured once per screen width and text size, from the
   * content's height, without an error showing.
   */
  const restKey = `${Math.round(windowWidth)}@${fontScale}`;
  const [restMeasure, setRestMeasure] = useState({ key: '', height: 0 });
  const restHeight = restMeasure.key === restKey ? restMeasure.height : estimateRest(windowWidth, fontScale);
  const { density, heroHeight } = fitSignUp(usableHeight, restHeight, fontScale);
  const showHero = heroHeight > 0;
  const { signup, isLoading } = useAuth();
  const { isGoogleLoading, signInWithGoogle: signInWithWebGoogle } = useGoogleAuth();
  const nativeGoogle = useNativeGoogleAuth();
  const googleLoading = nativeGoogle.isLoading || isGoogleLoading;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  // India's DPDP Act: the notice is accepted by a clear action, children need a parent's consent
  // (so eco is 18+), and marketing is a separate, optional choice. Being 18 or older is confirmed by
  // signing up, as the note under the Google button says, the same way Google sign-up confirms it.
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const nameInput = useRef<TextInput>(null);
  const emailInput = useRef<TextInput>(null);
  const passwordInput = useRef<TextInput>(null);
  const confirmInput = useRef<TextInput>(null);

  useEffect(() => {
    if (params.email) setEmail(params.email);
  }, [params.email]);

  const handleSubmit = async () => {
    if (isLoading || googleLoading) return;
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim() || cleanEmail.split('@')[0] || 'User';

    if (!cleanEmail || !password) {
      setErrorMessage('Enter your email and a password to continue.');
      (cleanEmail ? passwordInput : emailInput).current?.focus();
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Enter a valid email address.');
      emailInput.current?.focus();
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Use at least 8 characters for your password.');
      passwordInput.current?.focus();
      return;
    }

    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      setErrorMessage('Your password needs at least one letter and one number.');
      passwordInput.current?.focus();
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Those passwords do not match. Try again.');
      confirmInput.current?.focus();
      return;
    }

    if (!acceptPrivacy) {
      setErrorMessage('Accept the Privacy Notice to create an account.');
      return;
    }

    Keyboard.dismiss();
    const result = await signup({
      fullName: cleanName,
      email: cleanEmail,
      password,
      confirmPassword,
      acceptPrivacy: true,
      // Confirmed by signing up: the note under the Google button tells people this before they tap.
      confirmAdult: true,
      marketingOptIn,
    });

    if (result.success) {
      router.replace('/profile');
    } else {
      setErrorMessage(result.error || 'Could not create your account. Please try again.');
    }
  };

  const handleGoToLogin = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/login');
  };

  const handleGoogle = async () => {
    if (googleLoading || isLoading) return;
    Keyboard.dismiss();
    setErrorMessage(null);

    if (Platform.OS === 'web') {
      const webResult = await signInWithWebGoogle();
      if (webResult.success) router.replace('/profile');
      else if (webResult.error) setErrorMessage(webResult.error);
      return;
    }

    const nativeResult = await nativeGoogle.signInWithGoogle();
    if (nativeResult.success) router.replace('/profile');
    else if (!nativeResult.available) {
      const fallbackResult = await signInWithWebGoogle();
      if (fallbackResult.success) router.replace('/profile');
      else if (fallbackResult.error) setErrorMessage(fallbackResult.error);
    } else if (nativeResult.error) setErrorMessage(nativeResult.error);
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const clearError = () => {
    if (errorMessage) setErrorMessage(null);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background.canvas }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
        {/* "padding" on Android too: the app draws edge-to-edge there, so the window no longer
            resizes for the keyboard and the lower fields would sit under it. */}
        <KeyboardAvoidingView behavior="padding" style={styles.flex}>
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: density.padBottom },
              !showHero && { paddingTop: density.padTopNoHero },
            ]}
            showsVerticalScrollIndicator={false}
            bounces={false}
            alwaysBounceVertical={false}
            keyboardShouldPersistTaps="handled"
            // Interactive dismissal is iOS-only; on Android dragging the form dismisses the keyboard.
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          >
            <View
              style={styles.content}
              onLayout={(event) => {
                // Measure the plain form: an error message is extra height, not part of the layout.
                // (The scroll content itself stretches to fill the screen, so it can't be measured.)
                if (errorMessage) return;
                const rest = event.nativeEvent.layout.height - heroHeight - (densityHeight(density, fontScale) - density.padBottom);
                setRestMeasure((current) => (current.key === restKey ? current : { key: restKey, height: rest }));
              }}
            >
              {showHero ? (
                <View
                  style={[
                    styles.heroPanel,
                    {
                      height: heroHeight,
                      borderRadius: density.heroRadius,
                      backgroundColor: colors.surface.sage,
                      borderColor: colors.accent.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.heroGlow,
                      { backgroundColor: colors.surface.sand },
                    ]}
                  />
                  <Image
                    source={require('@/assets/images/signup-hero.png')}
                    style={styles.heroArt}
                    resizeMode="contain"
                    accessible={false}
                  />
                </View>
              ) : null}

              <View style={{ marginTop: density.headingTop, marginBottom: density.headingBottom }}>
                <Text accessibilityRole="header" style={[density.title, { color: colors.text.primary }]}>
                  Create your account
                </Text>
                {density.showSubtitle ? (
                  <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
                    Save favourites and check out in a heartbeat.
                  </Text>
                ) : null}
              </View>

              {errorMessage ? <AuthError message={errorMessage} style={{ marginBottom: density.headingBottom }} /> : null}

              <View style={{ gap: density.formGap }}>
                <AuthField
                  ref={nameInput}
                  outlined
                  dense
                  fieldHeight={density.fieldHeight}
                  label="Full name"
                  placeholder="Jane Doe"
                  value={fullName}
                  onChangeText={(value) => {
                    setFullName(value);
                    clearError();
                  }}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => emailInput.current?.focus()}
                />

                <AuthField
                  ref={emailInput}
                  outlined
                  dense
                  fieldHeight={density.fieldHeight}
                  label="Email address"
                  placeholder="you@example.com"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    clearError();
                  }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => passwordInput.current?.focus()}
                />

                <AuthField
                  ref={passwordInput}
                  outlined
                  dense
                  fieldHeight={density.fieldHeight}
                  label="Password"
                  password
                  placeholder="Create a password"
                  helper={density.showPasswordHelper ? '8+ characters with a letter and a number.' : undefined}
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    clearError();
                  }}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => confirmInput.current?.focus()}
                />

                <AuthField
                  ref={confirmInput}
                  outlined
                  dense
                  fieldHeight={density.fieldHeight}
                  label="Confirm password"
                  password
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChangeText={(value) => {
                    setConfirmPassword(value);
                    clearError();
                  }}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="go"
                  onSubmitEditing={handleSubmit}
                />

                <View style={{ gap: density.consentsGap, marginTop: density.consentsTop }}>
                  <AuthCheckbox
                    checked={acceptPrivacy}
                    onChange={(value) => {
                      setAcceptPrivacy(value);
                      clearError();
                    }}
                    accessibilityLabel="I agree to the Privacy Notice"
                    label={
                      <>
                        I agree to the{' '}
                        <Text
                          accessibilityRole="link"
                          onPress={() => router.push({ pathname: '/privacy', params: { from: '/signup' } })}
                          style={[styles.inlineLink, { color: colors.text.primary }]}
                        >
                          Privacy Notice
                        </Text>
                      </>
                    }
                  />
                  <AuthCheckbox
                    checked={marketingOptIn}
                    onChange={setMarketingOptIn}
                    label="Send me offers by email, SMS or WhatsApp (optional)"
                  />
                </View>

                <Touchable
                  onPress={handleSubmit}
                  disabled={isLoading || googleLoading}
                  activeOpacity={0.9}
                  accessibilityRole="button"
                  accessibilityLabel="Create account"
                  accessibilityState={{ disabled: isLoading || googleLoading, busy: isLoading }}
                  style={[
                    styles.primaryButton,
                    {
                      height: density.buttonHeight,
                      borderRadius: density.buttonRadius,
                      marginTop: density.buttonTop,
                      backgroundColor: colors.action.primary,
                      shadowColor: colors.shadow,
                      opacity: isLoading || googleLoading ? 0.62 : 1,
                    },
                  ]}
                >
                  {isLoading ? (
                    <ActivityIndicator size="small" color={colors.action.onPrimary} />
                  ) : (
                    <>
                      <Text style={[styles.primaryLabel, { color: colors.action.onPrimary }]}>
                        Create account
                      </Text>
                      <View
                        style={[
                          styles.primaryIcon,
                          { backgroundColor: `${colors.action.onPrimary}24` },
                        ]}
                      >
                        <Ionicons
                          name="arrow-forward"
                          size={16}
                          color={colors.action.onPrimary}
                        />
                      </View>
                    </>
                  )}
                </Touchable>
              </View>

              <View
                style={[styles.divider, { marginTop: density.dividerTop, marginBottom: density.dividerBottom }]}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                <View style={[styles.rule, { backgroundColor: colors.border.default }]} />
                <Text style={[styles.dividerText, { color: colors.text.secondary }]}>OR CONTINUE WITH</Text>
                <View style={[styles.rule, { backgroundColor: colors.border.default }]} />
              </View>

              <GoogleButton
                onPress={handleGoogle}
                loading={googleLoading}
                disabled={isLoading}
                style={{ height: density.googleHeight, borderRadius: density.googleRadius }}
              />
              {/* One note for both sign-up buttons: signing up is how people confirm they're 18 or older. */}
              <OAuthPrivacyNote
                lead="By signing up, you confirm you are 18 or older and agree to the"
                style={[styles.oauthNote, { marginTop: density.noteTop }]}
              />

              <View style={[styles.footer, { marginTop: density.footerTop }]}>
                <Text style={[styles.footerPrompt, { color: colors.text.secondary }]}>
                  Already have an account?
                </Text>
                <Touchable
                  onPress={handleGoToLogin}
                  activeOpacity={0.7}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Sign in to your account"
                >
                  <Text style={[styles.footerAction, { color: colors.action.primary }]}>
                    Sign in
                  </Text>
                </Touchable>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <View style={[styles.floatingBackWrap, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Touchable
          onPress={goBack}
          activeOpacity={0.7}
          hitSlop={10}
          style={[
            styles.backButton,
            {
              backgroundColor: colors.overlay.glass,
              borderColor: colors.border.default,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={18} color={colors.text.primary} />
        </Touchable>
      </View>

      <View
        style={[
          styles.brandPill,
          {
            top: insets.top + 8,
            backgroundColor: colors.overlay.glass,
            borderColor: colors.border.default,
          },
        ]}
        pointerEvents="none"
      >
        <View style={[styles.brandMark, { backgroundColor: colors.action.primary }]}>
          <Ionicons name="leaf" size={10} color={colors.action.onPrimary} />
        </View>
        <Text maxFontSizeMultiplier={1} style={[styles.brandText, { color: colors.text.primary }]}>eco</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  inlineLink: { ...font('semibold'), textDecorationLine: 'underline' },
  oauthNote: { paddingHorizontal: 8 },
  safeArea: { flex: 1 },
  flex: { flex: 1 },

  floatingBackWrap: {
    position: 'absolute',
    left: 16,
    zIndex: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandPill: {
    position: 'absolute',
    right: 16,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    zIndex: 10,
  },
  brandMark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    ...font('bold'),
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.7,
  },

  // Bottom padding (and top padding without the illustration) comes from the density.
  scrollContent: {
    flexGrow: 1,
    // When the content is shorter than the screen, the spare room goes above and below it.
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingTop: 2,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },

  // Height and corner radius come from the fit (see fitSignUp).
  heroPanel: {
    width: '100%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    top: -66,
    right: -30,
    opacity: 0.75,
  },
  heroArt: {
    width: '100%',
    height: '100%',
  },

  subtitle: {
    ...typography.bodySmall,
    marginTop: 5,
    maxWidth: 360,
  },

  // Height, corner radius and top margin come from the density.
  primaryButton: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 3,
  },
  primaryLabel: {
    ...typography.labelLarge,
  },
  primaryIcon: {
    position: 'absolute',
    right: 11,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerText: {
    ...typography.overline,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  footerPrompt: {
    ...typography.bodySmall,
  },
  footerAction: {
    ...typography.bodySmall,
    ...font('semibold'),
  },
});
