import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';
import { Toast } from '@ant-design/react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { KitButton } from '@/components/auth/kit-auth';
import { KitFormScreen } from '@/components/auth/kit-form-screen';
import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { privacyApi } from '@/services/privacy-api';
import { useBackTo } from '@/hooks/use-back-to';
import { haptics, useAppTheme } from '@/theme';

/** Email notification, from the kit (Figma 973:15808). */
export default function EmailNotificationsScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { user, isAuthenticated, isLoading } = useAuth();
  const userId = isAuthenticated ? user?.id : undefined;
  // Kept with the account it belongs to: never show one shopper's choice to the next one on this device.
  const [offers, setOffers] = useState<{ userId: string; on: boolean }>();
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const on = userId && offers?.userId === userId ? offers.on : undefined;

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
    }, [load]),
  );

  /** The same consent as "Marketing messages" in Account: on and off take one step each (DPDP Act). */
  const chooseOffers = async (next: boolean) => {
    if (!userId || saving.current) return;
    saving.current = true;
    haptics.selection();
    setOffers({ userId, on: next });
    try {
      const settings = await privacyApi.setMarketing(next);
      setOffers({ userId, on: settings.marketing.granted });
    } catch (error: any) {
      setOffers({ userId, on: !next });
      haptics.error();
      Toast.fail(error?.message || 'Could not save. Please try again.', 2.5);
    } finally {
      saving.current = false;
    }
  };

  const goBack = useBackTo(useLocalSearchParams<{ from?: string }>().from === '/settings' ? '/settings' : '/profile');

  return (
    <KitFormScreen backLabel="Back to account" onBack={goBack} bottomInset={false}>
      <SectionTitle>Email notification</SectionTitle>
      <View style={{ marginTop: s(20) }}>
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
            <Row title="Special Announcements" detail="Sale alerts and exclusive news, by email, SMS or WhatsApp" value={on} onChange={(next) => void chooseOffers(next)} />
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.editorial.rule }} />
            {/* eco has no bag reminders to send yet, so this can't be turned on. */}
            <Row title="Shopping Bag reminder" detail="Not available yet" value={false} />
          </>
        )}
      </View>
    </KitFormScreen>
  );
}

function Row({ title, detail, value, onChange }: { title: string; detail: string; value: boolean; onChange?: (next: boolean) => void }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, muted, accent, rule } = colors.editorial;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(16), paddingVertical: s(18) }}>
      <View style={{ flex: 1, gap: s(4) }}>
        <Text style={[headingFace, { color: onChange ? ink : muted, fontSize: fs(16) }]}>{title}</Text>
        <Text style={[headingFace, { color: muted, fontSize: fs(13), lineHeight: fs(13) * 1.5 }]}>{detail}</Text>
      </View>
      <Switch
        accessibilityLabel={`${title}. ${detail}`}
        value={value}
        disabled={!onChange}
        onValueChange={onChange}
        trackColor={{ false: rule, true: accent }}
        ios_backgroundColor={rule}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}
