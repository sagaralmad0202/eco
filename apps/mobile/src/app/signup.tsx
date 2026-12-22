import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { AuthIntro, AuthTabs, KitButton, KitCheckbox, KitField, KitLink, KitOr, KitPrivacyNote } from '@/components/auth/kit-auth';
import { KitFormScreen } from '@/components/auth/kit-form-screen';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text, type TextInput } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useGoogleAuth } from '@/hooks/use-google-auth';
import { useNativeGoogleAuth } from '@/hooks/use-native-google-auth';
import { haptics, useAppTheme } from '@/theme';
import { newPasswordError } from '@/utils/password-rules';

/** `form` is anything that doesn't belong to one field, such as the server's answer. */
type SignUpErrors = { email?: string; password?: string; privacy?: string; form?: string };

/** Register, from the kit (Figma 973:15617). Google stands where the kit shows Apple and Twitter. */
export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { signup, isLoading } = useAuth();
  const { isGoogleLoading, signInWithGoogle: signInWithWebGoogle } = useGoogleAuth();
  const nativeGoogle = useNativeGoogleAuth();
  const googleLoading = nativeGoogle.isLoading || isGoogleLoading;

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // India's DPDP Act: the notice is accepted by a clear action, children need a parent's consent
  // (so eco is 18+), and marketing is a separate, optional choice. Being 18 or older is confirmed by
  // signing up, as the note above the button says, the same way Google sign-up confirms it.
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [errors, setErrors] = useState<SignUpErrors>({});

  const lastNameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const locked = isLoading || googleLoading;

  useEffect(() => {
    if (params.email) setEmail(params.email);
  }, [params.email]);

  const clearError = (key: keyof SignUpErrors) => {
    if (errors[key] || errors.form) setErrors((current) => ({ ...current, [key]: undefined, form: undefined }));
  };

  /** This screen stays mounted (it's a hidden tab), so nothing typed is left behind. */
  const finish = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setPassword('');
    setAcceptPrivacy(false);
    setMarketingOptIn(false);
    router.replace('/profile');
  };

  const handleSubmit = async () => {
    if (locked) return;
    const cleanEmail = email.trim().toLowerCase();
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim() || cleanEmail.split('@')[0] || 'User';

    const found: SignUpErrors = {};
    if (!cleanEmail) found.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) found.email = 'Enter a valid email address.';
    found.password = newPasswordError(password);
    if (!acceptPrivacy) found.privacy = 'Accept the Privacy Notice to create an account.';
    setErrors(found);
    if (found.email || found.password || found.privacy) {
      haptics.error();
      if (found.email) emailRef.current?.focus();
      else if (found.password) passwordRef.current?.focus();
      return;
    }

    Keyboard.dismiss();
    const result = await signup({
      fullName,
      email: cleanEmail,
      password,
      acceptPrivacy: true,
      // Confirmed by signing up: the note above the button tells people this before they tap.
      confirmAdult: true,
      marketingOptIn,
    });

    if (result.success) {
      haptics.success();
      finish();
    } else {
      haptics.error();
      setErrors({ form: result.error || 'Could not create your account. Please try again.' });
    }
  };

  const handleGoogle = async () => {
    if (googleLoading || isLoading) return;
    Keyboard.dismiss();
    setErrors({});

    if (Platform.OS === 'web') {
      const webResult = await signInWithWebGoogle();
      if (webResult.success) finish();
      else if (webResult.error) setErrors({ form: webResult.error });
      return;
    }

    const nativeResult = await nativeGoogle.signInWithGoogle();
    if (nativeResult.success) finish();
    else if (!nativeResult.available) {
      const fallbackResult = await signInWithWebGoogle();
      if (fallbackResult.success) finish();
      else if (fallbackResult.error) setErrors({ form: fallbackResult.error });
    } else if (nativeResult.error) setErrors({ form: nativeResult.error });
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  // `signedOut` keeps the fingerprint prompt from opening just because the tab was switched.
  const goToLogin = () => router.replace({ pathname: '/login', params: { email: email.trim(), signedOut: '1' } });

  return (
    <KitFormScreen backLabel="Go back" onBack={goBack}>
      <AuthTabs active="signup" onChange={goToLogin} />
      <View style={{ marginTop: s(30), marginBottom: s(18) }}>
        <AuthIntro title="New to eco?">Register to speed up the checkout process and manage your orders</AuthIntro>
      </View>

      <View style={{ gap: s(12) }}>
        <View style={{ flexDirection: 'row', gap: s(16) }}>
          <View style={{ flex: 1 }}>
            <KitField
              label="First name"
              value={firstName}
              editable={!locked}
              onChangeText={setFirstName}
              maxLength={50}
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => lastNameRef.current?.focus()}
            />
          </View>
          <View style={{ flex: 1 }}>
            <KitField
              ref={lastNameRef}
              label="Last name"
              value={lastName}
              editable={!locked}
              onChangeText={setLastName}
              maxLength={49}
              autoCapitalize="words"
              autoComplete="family-name"
              textContentType="familyName"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => emailRef.current?.focus()}
            />
          </View>
        </View>
        <KitField
          ref={emailRef}
          label="Email Address"
          value={email}
          error={errors.email}
          editable={!locked}
          onChangeText={(value) => {
            setEmail(value);
            clearError('email');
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
          hint="8+ characters with a letter and a number."
          editable={!locked}
          onChangeText={(value) => {
            setPassword(value);
            clearError('password');
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
        />
      </View>

      <View style={{ marginTop: s(14), marginBottom: s(12) }}>
        <KitCheckbox
          checked={acceptPrivacy}
          error={errors.privacy}
          label="I agree to the Privacy Notice"
          onChange={(value) => {
            setAcceptPrivacy(value);
            clearError('privacy');
          }}
        >
          I agree to the <KitLink onPress={() => router.push({ pathname: '/privacy', params: { from: '/signup' } })}>Privacy Notice</KitLink>
        </KitCheckbox>
        <KitCheckbox checked={marketingOptIn} onChange={setMarketingOptIn} label="Send me offers by email, SMS or WhatsApp (optional)">
          Send me offers by email, SMS or WhatsApp (optional)
        </KitCheckbox>
      </View>

      {/* One note for both sign-up buttons: signing up is how people confirm they're 18 or older. */}
      <KitPrivacyNote from="/signup" lead="By signing up here or with Google, you confirm you are 18 or older and agree to the" />

      {errors.form ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[headingFace, { color: colors.status.danger.text, fontSize: fs(13), lineHeight: fs(13) * 1.5, textAlign: 'center', marginTop: s(14) }]}>{errors.form}</Text>
      ) : null}

      <View style={{ gap: s(16), marginTop: s(16) }}>
        <KitButton
          label={isLoading && !googleLoading ? 'Creating account…' : 'Register now'}
          dim={!email.trim() || !password || !acceptPrivacy}
          busy={isLoading && !googleLoading}
          disabled={googleLoading}
          onPress={() => void handleSubmit()}
        />
        <KitOr />
        <KitButton outline icon="google" label="Sign up with Google" busy={googleLoading} disabled={isLoading} onPress={() => void handleGoogle()} />
      </View>
    </KitFormScreen>
  );
}
