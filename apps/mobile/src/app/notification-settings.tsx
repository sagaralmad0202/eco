import { Toast } from '@ant-design/react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { KitButton } from '@/components/auth/kit-auth';
import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { KitToggle } from '@/components/profile/kit-toggle';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useBackTo } from '@/hooks/use-back-to';
import { notificationsApi, type NotificationChannel, type NotificationPreferences, type PreferenceChanges } from '@/services/notifications-api';
import { haptics, useAppTheme } from '@/theme';

/** What to be told about, in the app and by email: the same settings as in the web shop. Saved as soon as it is switched. */
export default function NotificationSettingsScreen() {
  const router = useRouter();
  const goBack = useBackTo(useLocalSearchParams<{ from?: string }>().from === '/notifications' ? '/notifications' : '/settings');
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { user, isAuthenticated, isLoading } = useAuth();
  const message = [headingFace, styles.center, { color: colors.editorial.body, fontSize: fs(14) }];

  return (
    <KitFormScreen backLabel="Go back" onBack={goBack} bottomInset={false}>
      <KitPageTitle>Notification settings</KitPageTitle>
      <View style={{ marginTop: s(24) }}>
        {isAuthenticated && user ? (
          // Never show one shopper's choices to the next one on this device.
          <Preferences key={user.id} />
        ) : isLoading ? null : (
          <View style={{ marginTop: s(24), gap: s(24) }}>
            <Text style={message}>Sign in to choose what we tell you.</Text>
            <KitButton label="Sign in" onPress={() => router.push('/login')} />
          </View>
        )}
      </View>
    </KitFormScreen>
  );
}

function Preferences() {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, body, label, muted, rule } = colors.editorial;
  const [saved, setSaved] = useState<NotificationPreferences | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setSaved(await notificationsApi.getPreferences());
    } catch {
      setFailed(true);
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const save = async (changes: PreferenceChanges, shown: NotificationPreferences) => {
    const before = saved;
    setBusy(true);
    setSaved(shown);
    try {
      setSaved(await notificationsApi.updatePreferences(changes));
    } catch {
      setSaved(before);
      haptics.error();
      Toast.fail('Couldn’t save your settings. Please try again.', 2.5);
    } finally {
      setBusy(false);
    }
  };

  if (!saved) {
    return failed ? (
      <View style={{ marginTop: s(24), gap: s(24) }}>
        <Text style={[headingFace, styles.center, { color: body, fontSize: fs(14) }]}>Couldn’t load your settings. Check your connection.</Text>
        <KitButton label="Try again" onPress={() => void load()} />
      </View>
    ) : (
      <ActivityIndicator style={{ marginTop: s(40) }} color={muted} accessibilityLabel="Loading your settings" />
    );
  }

  const title = [headingFace, { color: ink, fontSize: fs(18), lineHeight: fs(23) }];
  const detail = [headingFace, { color: label, fontSize: fs(14), lineHeight: fs(20), marginTop: s(4) }];
  const isOn = (channel: NotificationChannel) => saved[channel] && (channel === 'inApp' || saved.emailVerified);

  const main = (channel: NotificationChannel, name: string, hint: string) => {
    const blocked = channel === 'email' && !saved.emailVerified;
    return (
      <View style={[styles.row, { gap: s(12), paddingVertical: s(14) }]}>
        <View style={styles.text}>
          <Text style={title}>{name}</Text>
          <Text style={detail}>{hint}</Text>
        </View>
        <KitToggle
          label={`${name}. ${hint}`}
          value={isOn(channel)}
          dim={blocked}
          onChange={busy || blocked ? undefined : (on) => void save({ [channel]: on }, { ...saved, [channel]: on })}
        />
      </View>
    );
  };

  return (
    <View>
      {main('inApp', 'In the app', 'On the bell here and in the web shop')}
      {main('email', 'By email', saved.emailVerified ? 'To the address you sign in with' : 'Confirm your email address first')}
      {saved.categories.map((category) => (
        <View key={category.id} style={{ borderTopWidth: 1, borderTopColor: rule, paddingVertical: s(16) }}>
          <Text style={title}>{category.label}</Text>
          <Text style={detail}>{category.hint}</Text>
          {category.locked ? null : (
            <View style={[styles.row, { gap: s(32), marginTop: s(12) }]}>
              {(['inApp', 'email'] as const).map((channel) => {
                const name = channel === 'inApp' ? 'App' : 'Email';
                return (
                  <View key={channel} style={[styles.row, { gap: s(10) }]}>
                    <Text style={[headingFace, { color: body, fontSize: fs(14) }]}>{name}</Text>
                    <KitToggle
                      label={`${category.label}: ${channel === 'inApp' ? 'in the app' : 'by email'}`}
                      value={isOn(channel) && category[channel]}
                      dim={!isOn(channel)}
                      onChange={
                        busy || !isOn(channel)
                          ? undefined
                          : (on) =>
                              void save(
                                { categories: [{ id: category.id, [channel]: on }] },
                                { ...saved, categories: saved.categories.map((c) => (c.id === category.id ? { ...c, [channel]: on } : c)) },
                              )
                      }
                    />
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
});
