import { Toast } from '@ant-design/react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormScrollView } from '@/components/ui/form-scroll-view';
import { AuthError, AuthField } from '@/components/auth/AuthUI';
import { ScreenHeader } from '@/components/screen-header';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { useBackTo } from '@/hooks/use-back-to';
import { authStorage } from '@/services/auth-api';
import { privacyApi, type PrivacySettings } from '@/services/privacy-api';
import { haptics, layout, spacing, useAppTheme } from '@/theme';
import { saveDataExport } from '@/utils/save-data-export';

const REMOVED = [
  'Your profile, sign-in details and photo',
  'Saved addresses, bag, wishlist and reviews',
  'Messages you have sent us',
];

const KEPT = [
  'Past orders and payments, because tax and payment-dispute rules require them. They are no longer linked to you, and your phone number is removed from them.',
];

/**
 * Account erasure (DPDP Act). Typing DELETE guards against a stray tap; a
 * password-only account also enters its password, so a borrowed, unlocked phone
 * is not enough to erase someone's account.
 */
export default function DeleteAccountScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { isAuthenticated, setUser, disableBiometric } = useAuth();
  const { refreshCart } = useCart();

  const [settings, setSettings] = useState<PrivacySettings | null>(null);
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    privacyApi
      .getSettings()
      .then((value) => active && setSettings(value))
      .catch((err) => active && setError(err?.message || 'Could not load your account. Pull back and try again.'));
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const needsPassword = settings?.deletionNeedsPassword ?? true;
  const canDelete =
    Boolean(settings) && confirmText.trim() === 'DELETE' && (!needsPassword || password.length > 0) && !deleting;

  // Only Account links here.
  const goBack = useBackTo('/settings');

  async function downloadFirst() {
    if (exporting) return;
    setExporting(true);
    setError(null);
    try {
      const delivery = await saveDataExport(await privacyApi.exportData());
      if (delivery !== 'cancelled') Toast.info('Your data file is ready.', 1.5);
    } catch (err: any) {
      setError(err?.message || 'Could not prepare your data. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  async function deleteAccount() {
    if (!canDelete) return;
    haptics.warning();
    setDeleting(true);
    setError(null);
    try {
      await privacyApi.deleteAccount(needsPassword ? password : undefined);
      // The server has already revoked every session; forget this one locally.
      await authStorage.clear();
      // The account is gone, so is fingerprint / Face ID sign-in for it.
      await disableBiometric();
      setUser(null);
      void refreshCart();
      haptics.success();
      Toast.info('Your account has been deleted.', 2);
      router.replace('/');
    } catch (err: any) {
      haptics.error();
      setError(err?.message || 'Could not delete your account. Please try again.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.surface.default }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenHeader
        title="Delete account"
        leading={<IconButton icon="chevron-back" accessibilityLabel="Go back" size="sm" onPress={goBack} />}
      />
      {/* "padding" on Android too: the app draws edge-to-edge there, so the window no longer resizes for the keyboard. */}
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <FormScrollView
          style={{ backgroundColor: colors.background.default }}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.column}>
            {!isAuthenticated ? (
              <View style={styles.block}>
                <Text variant="headline" accessibilityRole="header">Sign in first</Text>
                <Text variant="body" tone="secondary">Sign in to the account you want to delete.</Text>
                <Button title="Sign in" fullWidth onPress={() => router.replace('/login')} />
              </View>
            ) : (
              <>
                <View style={styles.block}>
                  <Text variant="headline" accessibilityRole="header">Delete your eco account?</Text>
                  <Text variant="body" tone="secondary">
                    This can&apos;t be undone. If an order is still on its way, wait until it is delivered or cancelled.
                  </Text>
                </View>

                <List title="We delete" lines={REMOVED} />
                <List title="We keep" lines={KEPT} />

                <Button
                  title={exporting ? 'Preparing your data…' : 'Download my data first'}
                  variant="outline"
                  fullWidth
                  loading={exporting}
                  disabled={deleting}
                  onPress={downloadFirst}
                />

                <View style={styles.form}>
                  {needsPassword ? (
                    <AuthField
                      outlined
                      label="Password"
                      password
                      placeholder="Your current password"
                      value={password}
                      onChangeText={(value) => {
                        setPassword(value);
                        setError(null);
                      }}
                      autoComplete="current-password"
                      textContentType="password"
                    />
                  ) : null}
                  <AuthField
                    outlined
                    label="Type DELETE to confirm"
                    placeholder="DELETE"
                    value={confirmText}
                    onChangeText={(value) => {
                      setConfirmText(value);
                      setError(null);
                    }}
                    autoCapitalize="characters"
                    autoCorrect={false}
                  />
                </View>

                {error ? <AuthError message={error} /> : null}

                <Button
                  title="Delete my account"
                  variant="danger"
                  fullWidth
                  loading={deleting}
                  disabled={!canDelete}
                  onPress={deleteAccount}
                />
              </>
            )}
          </View>
        </FormScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function List({ title, lines }: { title: string; lines: string[] }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.list}>
      <Text variant="titleSmall" accessibilityRole="header">{title}</Text>
      {lines.map((line) => (
        <View key={line} style={styles.line}>
          <View style={[styles.dot, { backgroundColor: colors.icon.tertiary }]} />
          <Text variant="body" style={styles.lineText}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: layout.gutter, paddingBottom: spacing['3xl'] },
  column: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', gap: spacing.xl, paddingTop: spacing['2xl'] },
  block: { gap: spacing.sm },
  list: { gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  lineText: { flex: 1 },
  form: { gap: spacing.md },
});
