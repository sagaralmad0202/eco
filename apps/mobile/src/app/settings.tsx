import { ActionSheet, Modal, Toast } from '@ant-design/react-native';
import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { KitButton } from '@/components/auth/kit-auth';
import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { SettingList, type SettingRow } from '@/components/profile/setting-list';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { privacyApi, type PrivacySettings } from '@/services/privacy-api';
import { useBackTo } from '@/hooks/use-back-to';
import { profileApi } from '@/services/profile-api';
import { haptics, useAppTheme, useThemePreference, type ThemePreference } from '@/theme';
import { saveDataExport } from '@/utils/save-data-export';

const showDesignSystem = __DEV__ || process.env.EXPO_PUBLIC_SHOW_DESIGN_SYSTEM === 'true';
const APP_VERSION = Constants.expoConfig?.version;

/** "fingerprint" → "Fingerprint"; "Face ID" stays as it is. */
function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const APPEARANCE: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/**
 * Setting (Figma 417:615, "Setting"): profile, password and email notifications, then eco's own
 * settings in the same list. "Notifications" stands for the kit's Push Notifications row: eco
 * shows news while the app is open and by email, but sends no push messages yet.
 */
export default function SettingsScreen() {
  const router = useRouter();
  const goBack = useBackTo('/profile');
  const { colors, isDark } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { preference, setPreference } = useThemePreference();
  const { user, isAuthenticated, isLoading, logout, biometric, enableBiometric, disableBiometric } = useAuth();
  const { privacy } = usePrivacySettings(isAuthenticated ? user?.id : undefined);
  // Sign-in doesn't always carry the phone number, so it comes from the profile.
  const [profile, setProfile] = useState<{ userId: string; phone: string | null }>();
  const userId = isAuthenticated ? user?.id : undefined;
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      profileApi.get().then((fresh) => setProfile({ userId, phone: fresh.phone ?? null }), () => {});
    }, [userId]),
  );
  const phone = profile && profile.userId === userId ? profile.phone : user?.phone;
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savingBiometric, setSavingBiometric] = useState(false);

  async function downloadData() {
    if (exporting) return;
    haptics.light();
    setExporting(true);
    try {
      const delivery = await saveDataExport(await privacyApi.exportData());
      if (delivery !== 'cancelled') Toast.info('Your data file is ready.', 1.5);
    } catch (err: any) {
      Modal.alert('Could not prepare your data', err?.message || 'Please try again.', [{ text: 'OK' }]);
    } finally {
      setExporting(false);
    }
  }

  function chooseAppearance() {
    ActionSheet.showActionSheetWithOptions(
      {
        title: 'Appearance',
        options: [...APPEARANCE.map((option) => option.label), 'Cancel'],
        cancelButtonIndex: APPEARANCE.length,
        tintColor: colors.text.primary,
        userInterfaceStyle: isDark ? 'dark' : 'light',
      },
      (index) => {
        const choice = APPEARANCE[index];
        if (!choice || choice.value === preference) return;
        haptics.selection();
        setPreference(choice.value);
      },
    );
  }

  /** Fingerprint / Face ID sign-in: turning it on asks for a fingerprint or face once. */
  async function toggleBiometric() {
    if (savingBiometric) return;
    const label = biometric.support.label;
    if (biometric.enabledForCurrentUser) {
      Modal.alert(`Turn off ${label} sign-in?`, "You'll sign in with your password next time.", [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Turn off',
          onPress: async () => {
            haptics.selection();
            await disableBiometric();
            Toast.info(`${sentenceCase(label)} sign-in is off.`, 1.5);
          },
        },
      ]);
      return;
    }
    setSavingBiometric(true);
    try {
      const result = await enableBiometric();
      if (result.success) Toast.success(`${sentenceCase(label)} sign-in is on. eco will ask for it when you open the app.`, 3);
      else if (result.error) Toast.fail(result.error, 2.5);
    } finally {
      setSavingBiometric(false);
    }
  }

  function confirmLogout() {
    haptics.warning();
    const message = biometric.enabledForCurrentUser
      ? `You can sign back in with ${biometric.support.label}.`
      : 'You can sign back in at any time.';
    Modal.alert('Sign out?', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: { color: colors.status.danger.text },
        onPress: async () => {
          setIsLoggingOut(true);
          try {
            await logout();
            // Don't open the fingerprint / Face ID prompt the moment they've signed out.
            router.replace({ pathname: '/login', params: { signedOut: '1' } });
          } finally {
            setIsLoggingOut(false);
          }
        },
      },
    ]);
  }

  const rows: SettingRow[] = [
    ...(isAuthenticated && user
      ? [
          { title: 'Profile', lines: [user.fullName, user.email, phone].filter((line): line is string => Boolean(line)), route: { pathname: '/profile-details' as const, params: { from: '/settings' } } },
          { title: 'Password', lines: ['Change your password'], route: { pathname: '/change-password' as const, params: { from: '/settings' } } },
          { title: 'Notifications', lines: ['Orders, delivery and payments'], route: { pathname: '/notification-settings' as const, params: { from: '/settings' } } },
          {
            title: 'Email Notifications',
            lines: privacy ? [privacy.marketing.granted ? 'Subscribed to offers' : 'Unsubscribed from all'] : [],
            route: { pathname: '/email-notifications' as const, params: { from: '/settings' } },
          },
        ]
      : []),
    { title: 'Appearance', lines: APPEARANCE.filter((option) => option.value === preference).map((option) => option.label), onPress: chooseAppearance },
    ...(isAuthenticated && biometric.support.available
      ? [
          {
            title: `Sign in with ${biometric.support.label}`,
            lines: [savingBiometric ? 'Saving…' : biometric.enabledForCurrentUser ? 'On' : 'Off'],
            onPress: () => void toggleBiometric(),
            disabled: savingBiometric,
          },
        ]
      : []),
    { title: 'Privacy Notice', route: { pathname: '/privacy', params: { from: '/settings' } } },
    ...(showDesignSystem ? [{ title: 'Design system', route: '/design-system' as const }] : []),
    ...(isAuthenticated
      ? [
          { title: exporting ? 'Preparing your data…' : 'Download my data', onPress: () => void downloadData(), disabled: exporting },
          { title: 'Delete account', route: '/delete-account' as const, danger: true },
        ]
      : []),
  ];

  return (
    <KitFormScreen backLabel="Back to my account" onBack={goBack} bottomInset={false}>
      <KitPageTitle>Setting</KitPageTitle>
      <View style={{ marginTop: s(11.7), gap: s(24) }}>
        <SettingList rows={rows} />
        {isAuthenticated ? (
          <KitButton outline label="Sign out" busy={isLoggingOut} disabled={isLoading} onPress={confirmLogout} />
        ) : null}
        {APP_VERSION ? (
          <Text style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12), textAlign: 'center' }]}>Version {APP_VERSION}</Text>
        ) : null}
      </View>
    </KitFormScreen>
  );
}

/** The signed-in shopper's privacy settings (consents), reloaded each time the page comes into focus. */
function usePrivacySettings(userId?: string) {
  const [result, setResult] = useState<{ userId: string; settings: PrivacySettings }>();

  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      const settings = await privacyApi.getSettings();
      setResult({ userId, settings });
    } catch {
      // The rows stay usable without it: Download and Delete do not depend on it.
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  // Never show one shopper's choices to the next one on this device.
  const privacy = userId && result?.userId === userId ? result.settings : null;
  return { privacy };
}
