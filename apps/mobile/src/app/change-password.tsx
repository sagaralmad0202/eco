import { useCallback, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Toast } from '@ant-design/react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { KitButton, KitField } from '@/components/auth/kit-auth';
import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { KitBlackBar } from '@/components/home/editorial/kit-bag';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text, type TextInput } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useBackTo } from '@/hooks/use-back-to';
import { authApi } from '@/services/auth-api';
import { haptics, useAppTheme } from '@/theme';
import { newPasswordError } from '@/utils/password-rules';

type Field = 'current' | 'next' | 'confirm';
const EMPTY: Record<Field, string> = { current: '', next: '', confirm: '' };

/** Password, from the kit (Figma 973:15787): a signed-in shopper changes theirs. */
export default function ChangePasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { user, isAuthenticated, isLoading } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const refs = { current: useRef<TextInput>(null), next: useRef<TextInput>(null), confirm: useRef<TextInput>(null) };

  // This screen stays mounted (it's a hidden tab): leaving it clears the passwords.
  useFocusEffect(
    useCallback(
      () => () => {
        setForm(EMPTY);
        setErrors({});
      },
      [],
    ),
  );

  const goBack = useBackTo(useLocalSearchParams<{ from?: string }>().from === '/settings' ? '/settings' : '/profile');

  const submit = async () => {
    if (submitting.current) return;
    const found: Partial<Record<Field, string>> = {
      current: form.current ? undefined : 'Enter your current password.',
      next: newPasswordError(form.next) ?? (form.next === form.current ? 'Choose a password different from your current one.' : undefined),
      confirm: form.confirm === form.next ? undefined : 'Those passwords do not match.',
    };
    setErrors(found);
    const first = (['current', 'next', 'confirm'] as const).find((key) => found[key]);
    if (first) {
      haptics.error();
      refs[first].current?.focus();
      return;
    }
    Keyboard.dismiss();
    submitting.current = true;
    setBusy(true);
    try {
      await authApi.changePassword({ currentPassword: form.current, newPassword: form.next });
      haptics.success();
      setForm(EMPTY);
      Toast.success('Password changed. Your other devices are signed out.', 2.5);
      router.replace('/profile');
    } catch (error: any) {
      haptics.error();
      const message = error?.message || 'Your password could not be changed. Please try again.';
      if (error?.status === 401) setErrors({ current: message });
      else Toast.fail(message, 3);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const field = (key: Field, label: string, after?: Field) => (
    <KitField
      ref={refs[key]}
      password
      label={label}
      value={form[key]}
      error={errors[key]}
      hint={key === 'next' ? '8+ characters with a letter and a number.' : undefined}
      editable={!busy}
      onChangeText={(value) => {
        setForm((current) => ({ ...current, [key]: value }));
        if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
      }}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete={key === 'current' ? 'current-password' : 'new-password'}
      textContentType={key === 'current' ? 'password' : 'newPassword'}
      returnKeyType={after ? 'next' : 'go'}
      submitBehavior={after ? 'submit' : 'blurAndSubmit'}
      onSubmitEditing={() => (after ? refs[after].current?.focus() : void submit())}
    />
  );

  return (
    <KitFormScreen
      backLabel="Back to account"
      onBack={goBack}
      bottomInset={false}
      bar={isAuthenticated ? <KitBlackBar label="Save" a11y="Save the new password" busy={busy} bottomInset={insets.bottom} onPress={() => void submit()} /> : null}
    >
      <KitPageTitle>Password</KitPageTitle>
      {isAuthenticated ? (
        <>
          <View style={{ gap: s(16), marginTop: s(34.7), marginBottom: s(18) }}>
            {field('current', 'Enter Current Password', 'next')}
            {field('next', 'Enter New Password', 'confirm')}
            {/* The rule under the new password takes the gap, so the last field stays put. */}
            <View style={{ marginTop: -s(16) }}>{field('confirm', 'Confirm New Password')}</View>
          </View>
          {/* Also the way in for people who joined with Google and never chose a password. */}
          <Touchable
            accessibilityLabel="Email me a link to set a new password"
            activeOpacity={0.6}
            disabled={busy}
            onPress={() => {
              Keyboard.dismiss();
              router.push({ pathname: '/forgot-password', params: { email: user?.email ?? '', from: 'account' } });
            }}
            style={{ alignSelf: 'center', justifyContent: 'center', minHeight: 48, paddingHorizontal: s(16), marginTop: s(10) }}
          >
            <Text style={[headingFace, { color: colors.editorial.price, fontSize: fs(13), lineHeight: fs(13) * 1.6, textAlign: 'center' }]}>{'Don’t know it, or joined with Google?\nEmail me a link'}</Text>
          </Touchable>
        </>
      ) : isLoading ? null : (
        <View style={{ marginTop: s(32), gap: s(24) }}>
          <Text style={[headingFace, { color: colors.editorial.body, fontSize: fs(14), textAlign: 'center' }]}>Sign in to change your password.</Text>
          <KitButton label="Sign in" onPress={() => router.replace('/login')} />
        </View>
      )}
    </KitFormScreen>
  );
}
