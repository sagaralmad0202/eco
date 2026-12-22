import { useCallback, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { KitButton, KitField } from '@/components/auth/kit-auth';
import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { authApi } from '@/services/auth-api';
import { haptics, useAppTheme } from '@/theme';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Forgot password, in the style of the kit's Password page: emails a link to set a new one. */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  /** `from` is 'account' when a signed-in shopper comes from Change password. */
  const params = useLocalSearchParams<{ email?: string; from?: string }>();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const [email, setEmail] = useState(params.email ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  /** The server's answer, once a link has been asked for. */
  const [sent, setSent] = useState<string>();
  /** Goes up on every visit, so an answer to an earlier visit is ignored. */
  const visit = useRef(0);

  // This screen stays mounted (it's a hidden tab), so every visit starts fresh.
  useFocusEffect(
    useCallback(() => {
      setEmail(params.email ?? '');
      setError(undefined);
      setSent(undefined);
      setBusy(false);
      return () => {
        visit.current += 1;
      };
    }, [params.email]),
  );

  const fromAccount = params.from === 'account';
  const goBack = () => {
    if (fromAccount) router.replace('/change-password');
    // `signedOut` keeps the fingerprint prompt from opening just because they came back.
    else router.replace({ pathname: '/login', params: { email: email.trim(), signedOut: '1' } });
  };

  const submit = async () => {
    if (busy) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      haptics.error();
      setError('Enter a valid email address.');
      return;
    }
    Keyboard.dismiss();
    const current = visit.current;
    setBusy(true);
    setError(undefined);
    try {
      const response = await authApi.forgotPassword(cleanEmail);
      if (current !== visit.current) return;
      haptics.success();
      setSent(response.message || 'If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.');
    } catch (failure) {
      if (current !== visit.current) return;
      haptics.error();
      setError(failure instanceof Error ? failure.message : 'Could not send the reset link. Please try again.');
    } finally {
      if (current === visit.current) setBusy(false);
    }
  };

  const copy = [headingFace, { color: colors.editorial.body, fontSize: fs(14), lineHeight: fs(14) * 1.55, textAlign: 'center' as const }];
  const link = (label: string, onPress: () => void) => (
    <Touchable accessibilityLabel={label} activeOpacity={0.6} disabled={busy} onPress={onPress} style={{ alignSelf: 'center', justifyContent: 'center', minHeight: 48, paddingHorizontal: s(16), marginTop: s(10) }}>
      <Text style={[headingFace, { color: colors.editorial.price, fontSize: fs(14) }]}>{label}</Text>
    </Touchable>
  );

  return (
    <KitFormScreen backLabel={fromAccount ? 'Back to change password' : 'Back to sign in'} onBack={goBack}>
      <KitPageTitle>{sent ? 'Check your inbox' : 'Forgot password'}</KitPageTitle>
      {sent ? (
        <>
          <View style={{ gap: s(10), marginTop: s(20), marginBottom: s(28) }}>
            <Text accessibilityLiveRegion="polite" style={copy}>{sent}</Text>
            <Text style={[copy, { color: colors.editorial.muted, fontSize: fs(12) }]}>The link expires in 30 minutes and can only be used once.</Text>
          </View>
          <KitButton label={fromAccount ? 'Back to account' : 'Back to sign in'} onPress={fromAccount ? () => router.replace('/profile') : goBack} />
          {link('Use a different email', () => setSent(undefined))}
        </>
      ) : (
        <>
          <View style={{ gap: s(14), marginTop: s(20), marginBottom: s(28) }}>
            <Text style={copy}>Enter the email linked to your account and we’ll send a link to set a new password.</Text>
            <KitField
              label="Email Address"
              value={email}
              error={error}
              editable={!busy}
              onChangeText={(value) => {
                setEmail(value);
                if (error) setError(undefined);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={() => void submit()}
            />
          </View>
          <KitButton label="Send reset link" busy={busy} dim={!email.trim()} onPress={() => void submit()} />
          {fromAccount ? null : link('Back to sign in', goBack)}
        </>
      )}
    </KitFormScreen>
  );
}
