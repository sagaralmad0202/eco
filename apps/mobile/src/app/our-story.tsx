import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';

import { EditorialPage } from '@/components/editorial/editorial-page';
import { KitIcon } from '@/components/home/editorial/kit-icon';
import { KitLineField } from '@/components/home/editorial/kit-line-field';
import { headingFace, SectionTitle, useEditorialLayout, kitBarHeight } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { OUR_STORY } from '@/constants/our-story';
import { useAuth } from '@/context/auth-context';
import { privacyApi } from '@/services/privacy-api';
import { haptics, useAppTheme } from '@/theme';
import { looksLikeEmail } from '@/utils/email';

/** Our story (Figma 417:615): the story, a wide photo, then sign-up for news. */
export default function OurStoryScreen() {
  const { colors } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  return (
    <EditorialPage white footer={false}>
      <View style={{ paddingTop: s(33.75) }}>
        <SectionTitle ruleTop={32.6}>Our story</SectionTitle>
        <Text style={[headingFace, styles.copy, { color: colors.editorial.body, fontSize: fs(16), lineHeight: fs(24), minHeight: s(138), marginTop: s(17.3), paddingLeft: s(14.4), paddingRight: gutter }]}>
          {OUR_STORY.text}
        </Text>
        <Image source={OUR_STORY.photo} style={{ width, height: width * (238.88 / 383.2), marginTop: s(10.5) }} contentFit="cover" accessible={false} />
        <SignUp />
      </View>
    </EditorialPage>
  );
}

/** Signed in, this turns on offers for the account; signed out, it carries the email to Create account. */
function SignUp() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const { user, isAuthenticated } = useAuth();
  const userId = isAuthenticated ? user?.id : undefined;
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  // Kept with the account it belongs to, so the next shopper on this phone never sees it.
  const [joined, setJoined] = useState<{ userId: string; on: boolean }>();
  const on = Boolean(userId && joined?.userId === userId && joined.on);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      privacyApi.getSettings()
        .then((settings) => { if (active && !submitting.current) setJoined({ userId, on: settings.marketing.granted }); })
        .catch(() => {});
      return () => { active = false; };
    }, [userId]),
  );

  const submit = async () => {
    if (submitting.current) return;
    if (!userId) {
      if (!looksLikeEmail(email)) {
        haptics.error();
        setError('Enter a valid email address.');
        return;
      }
      Keyboard.dismiss();
      router.push({ pathname: '/signup', params: { email: email.trim() } });
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const settings = await privacyApi.setMarketing(true);
      setJoined({ userId, on: settings.marketing.granted });
      haptics.success();
    } catch (failure: any) {
      haptics.error();
      setError(failure?.message || 'Could not sign you up. Please try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const { body, muted, button, onButton } = colors.editorial;
  const small = [headingFace, styles.center, { color: muted, fontSize: fs(14), lineHeight: fs(22), minHeight: fs(44) }];
  return (
    <View style={{ marginTop: s(30.6) }}>
      <SectionTitle ruleTop={32.6}>Sign up</SectionTitle>
      <View style={[styles.form, { paddingHorizontal: gutter, marginTop: s(4.9), marginBottom: s(52.3), gap: s(9.5) }]}>
        <Text style={small}>Receive early access to new arrivals, sales, exclusive content, events and much more!</Text>
        {on ? (
          <Text accessibilityLiveRegion="polite" style={[small, { color: body }]}>You’re signed up. You can change this any time in Account, under Email notification.</Text>
        ) : userId ? (
          <>
            <Text style={[small, { color: body }]}>{user?.email}</Text>
            <Text style={small}>We’ll send offers by email, SMS or WhatsApp. You can stop them any time.</Text>
          </>
        ) : (
          <KitLineField label="Email address" value={email} onChangeText={(value) => { setEmail(value); setError(undefined); }} maxLength={254} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="go" onSubmitEditing={() => void submit()} error={error} />
        )}
        {userId && error ? <Text accessibilityLiveRegion="polite" style={[small, { color: colors.status.danger.text }]}>{error}</Text> : null}
      </View>
      {on ? null : (
        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Submit"
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={() => void submit()}
          style={[styles.submit, { minHeight: kitBarHeight(s), gap: s(24), backgroundColor: button }]}
        >
          {busy ? <ActivityIndicator size="small" color={onButton} /> : (
            <>
              <Text maxFontSizeMultiplier={1.3} style={[headingFace, { color: onButton, fontSize: fs(14), lineHeight: fs(24), letterSpacing: 0.14 }]}>SUBMIT</Text>
              <KitIcon name="arrow-right" size={s(20)} color={onButton} />
            </>
          )}
        </Touchable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  copy: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  center: { textAlign: 'center' },
  form: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  submit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
