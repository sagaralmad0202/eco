import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { Toast } from '@ant-design/react-native';
import { useFocusEffect } from 'expo-router';

import { KitField } from '@/components/auth/kit-auth';
import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { KitBlackBar } from '@/components/home/editorial/kit-bag';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { FadeImage } from '@/components/ui/fade-image';
import { Text, type TextInput } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import type { User } from '@/services/auth-api';
import { profileApi, type Profile } from '@/services/profile-api';
import { haptics, useAppTheme } from '@/theme';

type Details = { firstName: string; lastName: string; phone: string };

function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => Array.from(part)[0]).join('').toUpperCase();
}

/** Photo and name, then the shopper's details to edit in place (Figma 973:15747). Mount with the user's id as key. */
export function ProfileDetails({ user, onBack }: { user: User; onBack: () => void }) {
  const { setUser } = useAuth();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, band } = colors.editorial;
  const [profile, setProfile] = useState<Profile>();
  /** Only what was typed: a reload in the background never overwrites it. */
  const [edits, setEdits] = useState<Partial<Details>>({});
  const [errors, setErrors] = useState<Partial<Details>>({});
  const [busy, setBusy] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const lastName = useRef<TextInput>(null);
  const phone = useRef<TextInput>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Without it the name and email from sign-in still show, and only changed fields are ever sent.
      profileApi.get().then((fresh) => { if (mounted.current) setProfile(fresh); }, () => {});
    }, []),
  );

  const fullName = (profile?.fullName ?? user.fullName ?? '').trim();
  const [first = '', ...rest] = fullName.split(/\s+/);
  const saved: Details = { firstName: first, lastName: rest.join(' '), phone: profile?.phone ?? user.phone ?? '' };
  const value: Details = { ...saved, ...edits };
  const nextName = `${value.firstName.trim()} ${value.lastName.trim()}`.trim();
  const nextPhone = value.phone.replace(/[\s()+-]/g, '');
  const nameChanged = nextName !== fullName.replace(/\s+/g, ' ');
  const phoneChanged = nextPhone !== saved.phone.replace(/[\s()+-]/g, '');
  const changed = nameChanged || phoneChanged;

  const edit = (key: keyof Details) => (text: string) => {
    setEdits((current) => ({ ...current, [key]: text }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const save = async () => {
    if (busy || !changed) return;
    const found: Partial<Details> = {};
    if (nameChanged && nextName.length < 2) found.firstName = 'Enter your name';
    // The server's rule; an empty number removes it.
    if (phoneChanged && nextPhone && !/^\d{6,15}$/.test(nextPhone)) found.phone = 'Enter a valid phone number';
    setErrors(found);
    if (found.firstName || found.phone) {
      haptics.error();
      return;
    }
    Keyboard.dismiss();
    setBusy(true);
    try {
      const fresh = await profileApi.update({ ...(nameChanged ? { fullName: nextName } : {}), ...(phoneChanged ? { phone: nextPhone } : {}) });
      // Signed out meanwhile: don't bring the account back.
      if (!mounted.current) return;
      setProfile(fresh);
      setEdits({});
      setUser({ ...user, fullName: fresh.fullName ?? undefined, phone: fresh.phone ?? undefined });
      haptics.success();
      Toast.success('Profile saved', 1.5);
    } catch (error: any) {
      if (!mounted.current) return;
      haptics.error();
      if (error?.status === 409) setErrors({ phone: error.message });
      else Toast.fail(error?.message || 'Could not save. Please try again.', 3);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const photo = profile?.avatarUrl ?? user.avatar;
  const name = fullName || user.email.split('@')[0];
  const size = s(64);

  return (
    <KitFormScreen
      backLabel="Back to my account"
      onBack={onBack}
      bottomInset={false}
      bar={<KitBlackBar label="Save" busy={busy} disabled={!changed} onPress={() => void save()} />}
    >
      <KitPageTitle>Profile</KitPageTitle>
      <View accessible accessibilityLabel={`${name}, ${user.email}`} style={[styles.identity, { gap: s(13), marginTop: s(29.7) }]}>
        <View style={[styles.photo, { width: size, height: size, borderRadius: size / 2, backgroundColor: band }]}>
          {/* The initials stay behind the photo, so the circle is never blank while it loads. */}
          <Text maxFontSizeMultiplier={1.2} style={[headingFace, { color: ink, fontSize: fs(20) }]}>{initialsOf(name)}</Text>
          {photo && photo !== failedPhoto ? (
            <FadeImage accessible={false} source={{ uri: photo }} style={StyleSheet.absoluteFill} displayWidth={size} onError={() => setFailedPhoto(photo)} />
          ) : null}
        </View>
        <Text numberOfLines={2} style={[headingFace, styles.name, { color: ink, fontSize: fs(16), lineHeight: fs(24) }]}>{name}</Text>
      </View>

      <View style={{ gap: s(16), marginTop: s(30) }}>
        <KitField
          valueDrop={11} label="First name" value={value.firstName} error={errors.firstName} editable={!busy} maxLength={50}
          onChangeText={edit('firstName')} autoCapitalize="words" autoCorrect={false} autoComplete="given-name" textContentType="givenName"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => lastName.current?.focus()}
        />
        <KitField
          ref={lastName} valueDrop={11} label="Last name" value={value.lastName} editable={!busy} maxLength={49}
          onChangeText={edit('lastName')} autoCapitalize="words" autoCorrect={false} autoComplete="family-name" textContentType="familyName"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => phone.current?.focus()}
        />
        <KitField label="Email Address" value={user.email} editable={false} hint="You sign in with this email, so it can’t be changed here." />
        {/* The note under the email takes the gap, so this field stays put. */}
        <View style={{ marginTop: -s(16) }}>
          <KitField
            ref={phone} label="Phone Number" value={value.phone} error={errors.phone} editable={!busy} maxLength={20}
            onChangeText={edit('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber"
          />
        </View>
      </View>
    </KitFormScreen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center' },
  photo: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, minWidth: 0 },
});
