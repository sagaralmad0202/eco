import { Toast } from '@ant-design/react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, View, type ScrollView } from 'react-native';

import { AuthIntro, AuthTabs, KitButton, KitCheckbox, KitField, KitOr, KitPrivacyNote } from '@/components/auth/kit-auth';
import { KitFormScreen } from '@/components/auth/kit-form-screen';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text, type TextInput } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useGoogleAuth } from '@/hooks/use-google-auth';
import { useNativeGoogleAuth } from '@/hooks/use-native-google-auth';
import { haptics, useAppTheme } from '@/theme';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** "fingerprint" → "Fingerprint"; "Face ID" stays as it is. */
function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type LoginErrors = { email?: string; password?: string };

/** Sign in, from the kit (Figma 973:15591). Google stands where the kit shows Apple and Twitter. */
export default function LoginScreen() {
  const router = useRouter();
  // `signedOut` is set by Profile's Sign out, so the fingerprint prompt doesn't open straight away.
  const params = useLocalSearchParams<{ email?: string; signedOut?: string }>();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();

  const { login, biometric, loginWithBiometrics, enableBiometric } = useAuth();
  // IRCTC-style "Enable fingerprint" tick box: shown while fingerprint login isn't set up on this phone.
  const offerFingerprint = biometric.support.available && !biometric.account;
  const { isGoogleLoading, signInWithGoogle: signInWithWebGoogle } = useGoogleAuth();
  const nativeGoogle = useNativeGoogleAuth();
  const googleLoading = nativeGoogle.isLoading || isGoogleLoading;

  const [email, setEmail] = useState(params.email ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [enableFingerprint, setEnableFingerprint] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const busy = isSubmitting || googleLoading || biometricBusy || succeeded;
  // Fingerprint registered (a saved fingerprint / Face ID sign-in): the main button reads "Login
  // with Finger ID" instead of "Sign in", until a password is typed, or another account's email.
  const typedEmail = email.trim().toLowerCase();
  const biometricMode =
    biometric.canSignIn &&
    !succeeded &&
    password.length === 0 &&
    (typedEmail === '' || typedEmail === biometric.account);

  useEffect(() => {
    if (params.email) setEmail(params.email);
  }, [params.email]);

  // With a saved fingerprint / Face ID sign-in, the email is filled in for anyone who'd rather type the password.
  useEffect(() => {
    const account = biometric.account;
    if (!params.email && biometric.canSignIn && account) setEmail((current) => current || account);
  }, [params.email, biometric.canSignIn, biometric.account]);

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true)),
      Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false)),
      // On short phones the Sign in button ends up under the keyboard. Once the view has made
      // room for it, scroll the button back into view while the password is being typed.
      Keyboard.addListener('keyboardDidShow', () => {
        if (passwordRef.current?.isFocused()) scrollToEndSoon();
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  /** Scrolls to the end once the keyboard padding has been laid out. */
  function scrollToEndSoon() {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }

  const handleSubmit = async () => {
    if (busy) return;
    const found: LoginErrors = {};
    if (!typedEmail) found.email = 'Enter your email address.';
    else if (!EMAIL_PATTERN.test(typedEmail)) found.email = 'That email address doesn’t look right.';
    if (!password) found.password = 'Enter your password.';
    setErrors(found);
    if (found.email || found.password) {
      haptics.error();
      (found.email ? emailRef : passwordRef).current?.focus();
      return;
    }

    Keyboard.dismiss();
    setIsSubmitting(true);
    try {
      const result = await login(typedEmail, password);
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
        haptics.error();
        setErrors({ password: result.error || 'Email or password is incorrect. Please try again.' });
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
    if (result.usePassword) (email.trim() ? passwordRef : emailRef).current?.focus();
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
        setPassword('');
      };
    }, [succeeded]),
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <KitFormScreen backLabel="Go back" onBack={goBack} scrollRef={scrollRef}>
      <AuthTabs active="login" onChange={() => router.replace({ pathname: '/signup', params: { email: email.trim() } })} />
      <View style={{ marginTop: s(30), marginBottom: s(25) }}>
        <AuthIntro title="Have an account?">Sign in to speed up the checkout process and manage your orders</AuthIntro>
      </View>

      <View style={{ gap: s(13) }}>
        <KitField
          ref={emailRef}
          label="Email Address"
          value={email}
          error={errors.email}
          editable={!busy}
          onChangeText={(value) => {
            setEmail(value);
            if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <KitField
          ref={passwordRef}
          password
          label="Password"
          value={password}
          error={errors.password}
          editable={!busy}
          onChangeText={(value) => {
            setPassword(value);
            if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
          // Coming from the email field the keyboard is already up, so no keyboard event follows.
          onFocus={() => {
            if (keyboardVisible) scrollToEndSoon();
          }}
        />
        {offerFingerprint ? (
          <KitCheckbox checked={enableFingerprint} onChange={setEnableFingerprint} label={`Enable ${biometric.support.label} sign-in`}>
            Enable {biometric.support.label}
          </KitCheckbox>
        ) : null}
      </View>

      <Touchable
        accessibilityLabel="Forgot password?"
        activeOpacity={0.6}
        onPress={() => {
          Keyboard.dismiss();
          router.push({ pathname: '/forgot-password', params: { email: email.trim(), from: 'login' } });
        }}
        style={{ alignSelf: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: s(16), marginTop: s(40) - 10, marginBottom: s(60) - 10 }}
      >
        <Text style={[headingFace, { color: colors.editorial.price, fontSize: fs(14), lineHeight: fs(24) }]}>Forgot password?</Text>
      </Touchable>

      {biometricMode ? (
        <KitButton
          label={`Login with ${biometric.support.label}`}
          icon={biometric.support.kind === 'face' ? 'face-recognition' : 'fingerprint'}
          busy={biometricBusy}
          disabled={isSubmitting || googleLoading}
          onPress={() => {
            haptics.light();
            void handleBiometric();
          }}
        />
      ) : (
        <KitButton
          label={succeeded ? 'Signed in' : isSubmitting ? 'Signing in…' : 'Sign in'}
          dim={!typedEmail || !password}
          busy={isSubmitting}
          disabled={googleLoading || biometricBusy || succeeded}
          onPress={() => {
            haptics.light();
            void handleSubmit();
          }}
        />
      )}

      {!keyboardVisible ? (
        <View style={{ gap: s(15), marginTop: s(15) }}>
          <KitOr />
          <KitButton
            outline
            icon="google"
            label="Sign in with Google"
            busy={googleLoading}
            disabled={isSubmitting || biometricBusy || succeeded}
            onPress={() => void handleGoogle()}
          />
          <KitPrivacyNote from="/login" lead="By continuing with Google, you confirm you are 18 or older and agree to the" />
        </View>
      ) : null}
    </KitFormScreen>
  );
}
