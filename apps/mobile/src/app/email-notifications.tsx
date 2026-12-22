import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Toast } from '@ant-design/react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { KitButton } from '@/components/auth/kit-auth';
import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { KitBlackBar } from '@/components/home/editorial/kit-bag';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { privacyApi } from '@/services/privacy-api';
import { useBackTo } from '@/hooks/use-back-to';
import { haptics, useAppTheme } from '@/theme';

/** Email notification, from the kit (Figma 973:15808). */
export default function EmailNotificationsScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { user, isAuthenticated, isLoading } = useAuth();
  const userId = isAuthenticated ? user?.id : undefined;
  // Kept with the account it belongs to: never show one shopper's choice to the next one on this device.
  const [offers, setOffers] = useState<{ userId: string; on: boolean }>();
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const on = userId && offers?.userId === userId ? offers.on : undefined;
  /** The switch as set on screen; it is only sent when Save is tapped. */
  const [draft, setDraft] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const choice = draft ?? on;
  const changed = on !== undefined && choice !== on;

  const load = useCallback(async () => {
    if (!userId) return;
    setFailed(false);
    try {
      const settings = await privacyApi.getSettings();
      if (!saving.current) setOffers({ userId, on: settings.marketing.granted });
    } catch {
      setFailed(true);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      // This screen stays mounted (it's a hidden tab): a choice left unsaved is dropped.
      return () => setDraft(undefined);
    }, [load]),
  );

  /** The same consent as "Marketing messages" in Account: on and off take the same steps (DPDP Act). */
  const save = async () => {
    if (!userId || choice === undefined || !changed || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const settings = await privacyApi.setMarketing(choice);
      setOffers({ userId, on: settings.marketing.granted });
      setDraft(undefined);
      haptics.success();
      Toast.success('Saved', 1.5);
    } catch (error: any) {
      haptics.error();
      Toast.fail(error?.message || 'Could not save. Please try again.', 2.5);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const goBack = useBackTo(useLocalSearchParams<{ from?: string }>().from === '/settings' ? '/settings' : '/profile');

  return (
    <KitFormScreen backLabel="Back to account" onBack={goBack} bottomInset={false} bar={on === undefined ? null : <KitBlackBar label="Save" busy={busy} disabled={!changed} onPress={() => void save()} />}>
      <KitPageTitle>Email notification</KitPageTitle>
      <View style={{ marginTop: s(35.7) }}>
        {!isAuthenticated ? (
          isLoading ? null : (
            <View style={{ marginTop: s(12), gap: s(24) }}>
              <Text style={[headingFace, { color: colors.editorial.body, fontSize: fs(14), textAlign: 'center' }]}>Sign in to choose what we send you.</Text>
              <KitButton label="Sign in" onPress={() => router.push('/login')} />
            </View>
          )
        ) : on === undefined && failed ? (
          <View style={{ marginTop: s(12), gap: s(24) }}>
            <Text style={[headingFace, { color: colors.editorial.body, fontSize: fs(14), textAlign: 'center' }]}>Couldn’t load your choices. Check your connection.</Text>
            <KitButton label="Try again" onPress={() => void load()} />
          </View>
        ) : on === undefined ? (
          <ActivityIndicator style={{ marginTop: s(40) }} color={colors.editorial.muted} accessibilityLabel="Loading your choices" />
        ) : (
          <>
            <Row title="Special Announcements" detail="Offers by email, SMS or WhatsApp" value={choice ?? on} onChange={busy ? undefined : setDraft} available />
            <View style={{ height: 1, backgroundColor: isDark ? colors.editorial.rule : 'rgba(0,0,0,0.1)' }} />
            {/* eco has no bag reminders to send yet, so this can't be turned on. */}
            <Row title="Shopping Bag reminder" detail="Not available yet" value={false} />
          </>
        )}
      </View>
    </KitFormScreen>
  );
}

function Row({ title, detail, value, onChange, available = false }: { title: string; detail: string; value: boolean; onChange?: (next: boolean) => void; available?: boolean }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, label, muted } = colors.editorial;
  return (
    <View style={[styles.row, { paddingTop: s(18), paddingBottom: s(16), paddingLeft: s(18), paddingRight: s(12), gap: s(8) }]}>
      <View style={styles.text}>
        <Text style={[headingFace, { color: available ? ink : muted, fontSize: fs(18), lineHeight: fs(21), marginVertical: -s(2.5) }]}>{title}</Text>
        <Text style={[headingFace, { color: available ? label : muted, fontSize: fs(14), lineHeight: fs(22), marginTop: s(6.85) }]}>{detail}</Text>
      </View>
      <KitToggle label={`${title}. ${detail}`} value={value} onChange={onChange} dim={!available} />
    </View>
  );
}

/** The kit's switch: 56 × 30, a 24 knob, the accent colour when on. */
function KitToggle({ label, value, onChange, dim }: { label: string; value: boolean; onChange?: (next: boolean) => void; dim: boolean }) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  const { accent, rule } = colors.editorial;
  return (
    <Touchable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !onChange }}
      // react-native-web reads the ARIA prop, not accessibilityState.
      aria-checked={value}
      disabled={!onChange}
      haptic="selection"
      scaleTo={1}
      hitSlop={10}
      onPress={() => onChange?.(!value)}
      style={{ width: s(56), height: s(30), borderRadius: s(21), padding: s(3), alignItems: value ? 'flex-end' : 'flex-start', backgroundColor: value ? accent : rule, opacity: dim ? 0.5 : 1 }}
    >
      <View style={{ width: s(24), height: s(24), borderRadius: s(12), backgroundColor: '#F9F9F9' }} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, minWidth: 0 },
});
