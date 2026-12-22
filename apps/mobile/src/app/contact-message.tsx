import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { KitButton, KitField } from '@/components/auth/kit-auth';
import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text, type TextInput } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useBackTo } from '@/hooks/use-back-to';
import { contactApi } from '@/services/contact-api';
import { haptics, useAppTheme } from '@/theme';
import { looksLikeEmail } from '@/utils/email';

const FIELDS = ['fullName', 'email', 'message'] as const;
type Field = (typeof FIELDS)[number];
const MESSAGE_MAX = 5000;

/** Send a message: opened from Contact us. */
export default function ContactMessageScreen() {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { user } = useAuth();
  const goBack = useBackTo('/contact');
  const name = user?.fullName ?? '';
  const address = user?.email ?? '';
  const [form, setForm] = useState<Record<Field, string>>({ fullName: name, email: address, message: '' });
  const [errors, setErrors] = useState<Partial<Record<Field | 'form', string>>>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submitting = useRef(false);
  const refs = { fullName: useRef<TextInput>(null), email: useRef<TextInput>(null), message: useRef<TextInput>(null) };

  // Follows the account: this screen stays mounted, so one shopper's details must not stay for the next.
  useEffect(() => {
    setForm({ fullName: name, email: address, message: '' });
    setErrors({});
  }, [name, address]);

  // Coming back after sending starts a new message; an unsent one is kept.
  useFocusEffect(useCallback(() => () => setSent(false), []));

  const change = (field: Field) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const submit = async () => {
    if (submitting.current) return;
    const found: Partial<Record<Field, string>> = {
      fullName: form.fullName.trim() ? undefined : 'Enter your name.',
      email: looksLikeEmail(form.email) ? undefined : 'Enter a valid email address.',
      message: form.message.trim() ? undefined : 'Write your message.',
    };
    setErrors(found);
    const first = FIELDS.find((field) => found[field]);
    if (first) {
      haptics.error();
      refs[first].current?.focus();
      return;
    }
    Keyboard.dismiss();
    submitting.current = true;
    setBusy(true);
    try {
      await contactApi.send({ fullName: form.fullName.trim(), email: form.email.trim(), message: form.message.trim() });
      haptics.success();
      setForm((current) => ({ ...current, message: '' }));
      setSent(true);
    } catch (error: any) {
      haptics.error();
      setErrors({ form: error?.message || 'Your message could not be sent. Please try again.' });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const copy = [headingFace, styles.center, { color: colors.editorial.body, fontSize: fs(14), lineHeight: fs(14) * 1.55 }];

  return (
    <KitFormScreen backLabel="Back to contact us" onBack={goBack} bottomInset={false}>
      <KitPageTitle>Send a message</KitPageTitle>
      {sent ? (
        <View style={{ marginTop: s(24), gap: s(24) }}>
          <Text accessibilityLiveRegion="polite" style={copy}>Thank you. We have your message.</Text>
          <KitButton label="Done" onPress={goBack} />
          <KitButton outline label="Send another" onPress={() => setSent(false)} />
        </View>
      ) : (
        <View style={{ marginTop: s(16), gap: s(16) }}>
          <KitField ref={refs.fullName} label="Your name" value={form.fullName} onChangeText={change('fullName')} error={errors.fullName} maxLength={200} autoComplete="name" textContentType="name" returnKeyType="next" onSubmitEditing={() => refs.email.current?.focus()} />
          <KitField ref={refs.email} label="Email address" value={form.email} onChangeText={change('email')} error={errors.email} maxLength={254} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="next" onSubmitEditing={() => refs.message.current?.focus()} />
          <KitField ref={refs.message} label="Message" value={form.message} onChangeText={change('message')} error={errors.message} maxLength={MESSAGE_MAX} multiline textAlignVertical="top" style={{ minHeight: s(130), paddingTop: s(14), paddingBottom: s(10) }} />
          {errors.form ? <Text accessibilityLiveRegion="polite" style={[copy, { color: colors.status.danger.text }]}>{errors.form}</Text> : null}
          <View style={{ marginTop: s(12) }}>
            <KitButton label="Send message" busy={busy} onPress={() => void submit()} />
          </View>
        </View>
      )}
    </KitFormScreen>
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
