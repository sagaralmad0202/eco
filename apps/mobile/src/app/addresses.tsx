import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, StyleSheet, View, type TextInputProps } from 'react-native';
import { Modal, Toast } from '@ant-design/react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';

import { KitButton, KitCheckbox, KitField } from '@/components/auth/kit-auth';
import { KitFormScreen } from '@/components/auth/kit-form-screen';
import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text, type TextInput } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useBackTo } from '@/hooks/use-back-to';
import { checkoutApi, type ShippingAddress } from '@/services/checkout-api';
import { haptics, useAppTheme } from '@/theme';

const FIELDS = ['firstName', 'lastName', 'line1', 'line2', 'city', 'state', 'postalCode', 'phone'] as const;
type Field = (typeof FIELDS)[number];
type Form = Record<Field, string>;
type FormErrors = Partial<Form>;

const formFor = (name = '', phone = '', address?: ShippingAddress): Form => {
  const [firstName = '', ...rest] = (address?.fullName ?? name).trim().split(/\s+/);
  return {
    firstName,
    lastName: rest.join(' '),
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    city: address?.city ?? '',
    state: address?.state ?? '',
    postalCode: address?.postalCode ?? '',
    phone: (address?.phone ?? phone).replace(/\D/g, '').slice(-10),
  };
};

/** The same rules as checkout and the server. */
function formErrors(form: Form): FormErrors {
  const errors: FormErrors = {};
  if (`${form.firstName.trim()} ${form.lastName.trim()}`.trim().length < 2) errors.firstName = 'Enter the name';
  if (form.line1.trim().length < 5) errors.line1 = 'Enter the street address';
  if (form.city.trim().length < 2) errors.city = 'Enter the city';
  if (form.state.trim().length < 2) errors.state = 'Enter the state';
  if (!/^[1-9]\d{5}$/.test(form.postalCode)) errors.postalCode = 'Enter a 6-digit PIN code';
  if (!/^[6-9]\d{9}$/.test(form.phone)) errors.phone = 'Enter a 10-digit mobile number';
  return errors;
}

/** Shipping address, from the kit (Figma 973:18143): saved addresses, each with a pencil, then a row to add one. */
export default function AddressesScreen() {
  const router = useRouter();
  const leave = useBackTo('/profile');
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { user, isAuthenticated, isLoading } = useAuth();
  const userId = isAuthenticated ? user?.id : undefined;
  const { ink, body, muted, rule } = colors.editorial;

  // Kept with the account it belongs to: never show one shopper's addresses to the next one on this device.
  const [saved, setSaved] = useState<{ userId: string; items: ShippingAddress[] }>();
  const [failed, setFailed] = useState(false);
  /** The open form: a saved address, or 'new'. */
  const [editing, setEditing] = useState<ShippingAddress | 'new' | null>(null);
  const [form, setForm] = useState<Form>(() => formFor());
  const [makeDefault, setMakeDefault] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const inputs = useRef<Partial<Record<Field, TextInput | null>>>({});

  const addresses = userId && saved?.userId === userId ? saved.items : undefined;

  const load = useCallback(async () => {
    if (!userId) return;
    setFailed(false);
    try {
      const { data } = await checkoutApi.listAddresses();
      setSaved({ userId, items: data.filter((address) => address.type === 'SHIPPING') });
    } catch {
      setFailed(true);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      // This screen stays mounted (it's a hidden tab): come back to the list, not a half-filled form.
      return () => setEditing(null);
    }, [load]),
  );

  // Android's back button closes the form before it leaves the screen.
  useFocusEffect(
    useCallback(() => {
      if (!editing) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!working.current) setEditing(null);
        return true;
      });
      return () => subscription.remove();
    }, [editing]),
  );

  const open = (address: ShippingAddress | 'new') => {
    setForm(address === 'new' ? formFor(user?.fullName, user?.phone) : formFor('', '', address));
    setMakeDefault(false);
    setErrors({});
    setEditing(address);
  };

  const goBack = () => {
    if (working.current) return;
    if (editing) setEditing(null);
    else leave();
  };

  /** Runs one change, then shows the list as the server now has it. */
  const change = async (action: () => Promise<unknown>, done: string) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try {
      await action();
      await load();
      haptics.success();
      setEditing(null);
      Toast.success(done, 1.5);
    } catch (error: any) {
      haptics.error();
      Toast.fail(error?.message || 'Could not save. Please try again.', 3);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const save = () => {
    if (!editing || working.current) return;
    const found = formErrors(form);
    setErrors(found);
    const first = FIELDS.find((key) => found[key]);
    if (first) {
      haptics.error();
      inputs.current[first]?.focus();
      return;
    }
    Keyboard.dismiss();
    const line2 = form.line2.trim();
    const details = {
      type: 'SHIPPING' as const,
      fullName: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
      phone: form.phone,
      line1: form.line1.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      postalCode: form.postalCode,
    };
    if (editing === 'new') {
      void change(
        () => checkoutApi.createAddress({ ...details, ...(line2 ? { line2 } : {}), country: 'IN', isDefault: makeDefault || !addresses?.length }),
        'Address added',
      );
    } else {
      // An empty landmark is sent too, so it can be cleared.
      void change(
        () => checkoutApi.updateAddress(editing.id, { ...details, line2, country: editing.country, isDefault: editing.isDefault || makeDefault }),
        'Address saved',
      );
    }
  };

  const confirmRemove = (address: ShippingAddress) => {
    if (working.current) return;
    Keyboard.dismiss();
    Modal.alert('Remove this address?', 'Orders you have already placed keep their address.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: { color: colors.status.danger.text },
        onPress: () => void change(() => checkoutApi.removeAddress(address.id), 'Address removed'),
      },
    ]);
  };

  const field = (key: Field, label: string, props?: TextInputProps) => {
    const next = FIELDS[FIELDS.indexOf(key) + 1];
    const digits = key === 'postalCode' || key === 'phone';
    return (
      <KitField
        ref={(input) => { inputs.current[key] = input; }}
        label={label}
        value={form[key]}
        error={errors[key]}
        editable={!busy}
        onChangeText={(value) => {
          setForm((current) => ({ ...current, [key]: digits ? value.replace(/\D/g, '') : value }));
          if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
        }}
        keyboardType={digits ? 'number-pad' : 'default'}
        autoCapitalize={digits ? 'none' : 'words'}
        autoCorrect={false}
        returnKeyType={next ? 'next' : 'done'}
        submitBehavior={next ? 'submit' : 'blurAndSubmit'}
        onSubmitEditing={next ? () => inputs.current[next]?.focus() : undefined}
        {...props}
      />
    );
  };
  const pair = (left: ReactNode, right: ReactNode) => (
    <View style={{ flexDirection: 'row', gap: s(16) }}>
      <View style={styles.flex}>{left}</View>
      <View style={styles.flex}>{right}</View>
    </View>
  );
  const message = [headingFace, { color: body, fontSize: fs(14), lineHeight: fs(14) * 1.55, textAlign: 'center' as const }];

  if (editing) {
    return (
      <KitFormScreen backLabel="Back to shipping addresses" onBack={goBack} bottomInset={false}>
        <SectionTitle>{editing === 'new' ? 'Add address' : 'Edit address'}</SectionTitle>
        <View style={{ gap: s(12), marginTop: s(16), marginBottom: s(16) }}>
          {pair(
            field('firstName', 'First name', { maxLength: 50, autoComplete: 'given-name', textContentType: 'givenName' }),
            field('lastName', 'Last name', { maxLength: 49, autoComplete: 'family-name', textContentType: 'familyName' }),
          )}
          {field('line1', 'Address', { maxLength: 200, textContentType: 'streetAddressLine1' })}
          {field('line2', 'Landmark (optional)', { maxLength: 200 })}
          {field('city', 'City', { maxLength: 100, textContentType: 'addressCity' })}
          {pair(
            field('state', 'State', { maxLength: 100, textContentType: 'addressState' }),
            field('postalCode', 'PIN code', { maxLength: 6, autoComplete: 'postal-code', textContentType: 'postalCode' }),
          )}
          {field('phone', 'Phone number', { maxLength: 10, keyboardType: 'phone-pad', textContentType: 'telephoneNumber' })}
          {addresses?.length && (editing === 'new' || !editing.isDefault) ? (
            <KitCheckbox checked={makeDefault} onChange={setMakeDefault} label="Use as my default address">Use as my default address</KitCheckbox>
          ) : null}
        </View>
        <KitButton label={editing === 'new' ? 'Add now' : 'Save'} busy={busy} onPress={save} />
        {editing === 'new' ? null : (
          <Touchable accessibilityLabel="Remove this address" activeOpacity={0.6} disabled={busy} onPress={() => confirmRemove(editing)} style={styles.remove}>
            <Text style={[headingFace, { color: colors.status.danger.text, fontSize: fs(14) }]}>Remove address</Text>
          </Touchable>
        )}
      </KitFormScreen>
    );
  }

  return (
    <KitFormScreen backLabel="Back to account" onBack={goBack} bottomInset={false}>
      <SectionTitle>Shipping address</SectionTitle>
      <View style={{ marginTop: s(18) }}>
        {!isAuthenticated ? (
          isLoading ? null : (
            <View style={{ marginTop: s(12), gap: s(24) }}>
              <Text style={message}>Sign in to see your addresses.</Text>
              <KitButton label="Sign in" onPress={() => router.push('/login')} />
            </View>
          )
        ) : !addresses && failed ? (
          <View style={{ marginTop: s(12), gap: s(24) }}>
            <Text style={message}>Couldn’t load your addresses. Check your connection.</Text>
            <KitButton label="Try again" onPress={() => void load()} />
          </View>
        ) : !addresses ? (
          <ActivityIndicator style={{ marginTop: s(40) }} color={muted} accessibilityLabel="Loading your addresses" />
        ) : (
          <>
            {addresses.map((address) => (
              <View key={address.id} style={[styles.row, { paddingLeft: s(16), paddingVertical: s(16), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: rule }]}>
                <View style={[styles.flex, { gap: s(4) }]}>
                  <Text style={[headingFace, { color: ink, fontSize: fs(14) }]}>
                    {address.fullName}
                    {address.isDefault ? <Text style={[headingFace, { color: muted, fontSize: fs(10), letterSpacing: 1 }]}>{'   DEFAULT'}</Text> : null}
                  </Text>
                  <Text style={[headingFace, { color: body, fontSize: fs(13), lineHeight: fs(13) * 1.5 }]}>
                    {[address.line1, address.line2, address.city, `${address.state} ${address.postalCode}`].filter(Boolean).join(', ')}
                  </Text>
                  <Text style={[headingFace, { color: body, fontSize: fs(13) }]}>{address.phone}</Text>
                </View>
                <Touchable accessibilityLabel={`Edit address, ${address.fullName}, ${address.line1}`} activeOpacity={0.6} onPress={() => open(address)} style={styles.icon}>
                  <Ionicons name="pencil-outline" size={18} color={ink} />
                </Touchable>
              </View>
            ))}
            <Touchable accessibilityLabel="Add new shipping address" activeOpacity={0.6} onPress={() => open('new')} style={[styles.row, { paddingLeft: s(16), minHeight: Math.max(56, s(72)) }]}>
              <Text style={[headingFace, styles.flex, { color: ink, fontSize: fs(16) }]}>Add New Shipping Address</Text>
              <View style={styles.icon}>
                <Ionicons name="add" size={22} color={ink} />
              </View>
            </Touchable>
          </>
        )}
      </View>
    </KitFormScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  remove: { alignSelf: 'center', justifyContent: 'center', minHeight: 48, paddingHorizontal: 16, marginTop: 8 },
});
