import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Ionicons } from '@expo/vector-icons';

import { haptics, typography, useAppTheme } from '@/theme';
import { authApi } from '@/services/auth-api';
import { AuthButton, AuthError, AuthField, AuthModalShell } from './AuthUI';

type ForgotPasswordModalProps = {
  visible: boolean;
  initialEmail?: string;
  onClose: () => void;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordModal({ visible, initialEmail, onClose }: ForgotPasswordModalProps) {
  const { colors } = useAppTheme();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [sentMessage, setSentMessage] = useState('');
  const [fieldFocused, setFieldFocused] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setEmail(initialEmail ?? '');
    setLoading(false);
    setError(null);
    setSent(false);
    setSentMessage('');
    setFieldFocused(false);
  }, [visible, initialEmail]);

  const submit = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await authApi.forgotPassword(cleanEmail);
      setSent(true);
      // The field unmounts without a blur event, so let the dialog settle back to the centre.
      setFieldFocused(false);
      haptics.success();
      setSentMessage(
        response.message ||
          'If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send the reset link. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthModalShell visible={visible} onClose={onClose} fieldFocused={fieldFocused}>
      {sent ? (
        <>
          <View style={[styles.iconWrap, { backgroundColor: colors.status.success.surface }]}>
            <Ionicons name="checkmark" size={24} color={colors.status.success.text} />
          </View>
          <Text style={[styles.title, { color: colors.text.primary }]}>Check your inbox</Text>
          <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
            {sentMessage}
          </Text>
          <Text style={[styles.finePrint, { color: colors.text.secondary }]}>
            The link expires in 30 minutes and can only be used once.
          </Text>
          <View style={styles.action}>
            <AuthButton label="Back to sign in" onPress={onClose} />
          </View>
        </>
      ) : (
        <>
          <View style={[styles.iconWrap, { backgroundColor: colors.surface.muted }]}>
            <Ionicons name="key-outline" size={23} color={colors.text.primary} />
          </View>
          <Text style={[styles.title, { color: colors.text.primary }]}>Forgot password?</Text>
          <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
            Enter the email linked to your account and we&apos;ll send a reset link.
          </Text>

          <AuthField
            label="Email address"
            placeholder="you@example.com"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (error) setError(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={submit}
            onFocus={() => setFieldFocused(true)}
            onBlur={() => setFieldFocused(false)}
          />

          {error ? (
            <View style={styles.errorWrap}>
              <AuthError message={error} />
            </View>
          ) : null}

          <View style={[styles.action, error ? styles.actionTight : null]}>
            <AuthButton label="Send reset link" loading={loading} onPress={submit} />
          </View>
        </>
      )}
    </AuthModalShell>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 6,
    marginBottom: 14,
  },
  title: {
    ...typography.titleLarge,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.bodySmall,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  finePrint: {
    ...typography.caption,
    textAlign: 'center',
    marginTop: -10,
    marginBottom: 20,
    opacity: 0.85,
  },
  errorWrap: { marginTop: 12 },
  action: { marginTop: 16 },
  actionTight: { marginTop: 0 },
});
