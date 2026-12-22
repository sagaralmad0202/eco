import { useState, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Image, StyleSheet, View, type TextInputProps } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';

import { Diamond, headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text, TextInput } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { haptics, useAppTheme } from '@/theme';

/** Building blocks of the kit's account screens (Figma 973:15591, 15617, 15787, 15808). */

/** SIGN IN | REGISTER: the open one is dark over an accent line and diamond. */
export function AuthTabs({ active, onChange }: { active: 'login' | 'signup'; onChange: () => void }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, muted, rule, accent } = colors.editorial;
  return (
    <View accessibilityRole="tablist" style={styles.row}>
      {([['login', 'SIGN IN'], ['signup', 'REGISTER']] as const).map(([key, label]) => {
        const selected = key === active;
        return (
          <Touchable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={selected ? `${label}, open` : label}
            accessibilityState={{ selected }}
            aria-selected={selected}
            activeOpacity={0.6}
            haptic="selection"
            onPress={selected ? undefined : onChange}
            style={[styles.tab, { minHeight: Math.max(48, s(48)) }]}
          >
            <Text maxFontSizeMultiplier={1.3} style={[headingFace, { color: selected ? ink : muted, fontSize: fs(14), letterSpacing: fs(14) * 0.14 }]}>{label}</Text>
            <View style={[styles.tabLine, { height: selected ? 1.5 : StyleSheet.hairlineWidth, backgroundColor: selected ? accent : rule }]} />
            {selected ? <Diamond size={6} color={accent} style={styles.tabDiamond} /> : null}
          </Touchable>
        );
      })}
    </View>
  );
}

/** The tracked question and the line under it. */
export function AuthIntro({ title, children }: { title: string; children: string }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  return (
    <View style={{ alignItems: 'center', gap: s(8) }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={[headingFace, styles.centerText, { color: colors.editorial.ink, fontSize: fs(16), letterSpacing: fs(16) * 0.14 }]}>{title.toUpperCase()}</Text>
      <Text style={[headingFace, styles.centerText, { color: colors.editorial.body, fontSize: fs(14), lineHeight: fs(14) * 1.55, maxWidth: s(300) }]}>{children}</Text>
    </View>
  );
}

type KitFieldProps = TextInputProps & {
  label: string;
  error?: string;
  /** Hides the text, with an eye to show it. */
  password?: boolean;
  /** What is expected, shown under the line until there is an error. */
  hint?: string;
  /** Shows the name in small type above the value, for a form that is already filled in. */
  labelAbove?: boolean;
  ref?: Ref<TextInput>;
};

/** The kit's field: its name as the placeholder, over one line. */
export function KitField({ label, error, password, hint, labelAbove, ref, style, onFocus, onBlur, ...props }: KitFieldProps) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, muted, rule } = colors.editorial;
  const danger = colors.status.danger.text;
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const note = error ?? hint;
  return (
    <View style={styles.field}>
      {labelAbove ? <Text accessible={false} style={[headingFace, { color: muted, fontSize: fs(12) }]}>{label}</Text> : null}
      <View style={[styles.row, { alignItems: 'center', borderBottomWidth: 1, borderBottomColor: error ? danger : focused ? ink : rule }]}>
        <TextInput
          placeholder={labelAbove ? undefined : label}
          placeholderTextColor={muted}
          maxFontSizeMultiplier={1.5}
          {...props}
          ref={ref}
          accessibilityLabel={error ? `${label}. ${error}` : label}
          secureTextEntry={password ? !visible : props.secureTextEntry}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }}
          style={[headingFace, styles.input, { color: ink, fontSize: Math.max(15, fs(15)), minHeight: labelAbove ? 44 : Math.max(48, s(50)) }, style]}
        />
        {password ? (
          <Touchable
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
            activeOpacity={0.6}
            onPress={() => { haptics.selection(); setVisible((current) => !current); }}
            style={styles.eye}
          >
            <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={18} color={muted} />
          </Touchable>
        ) : null}
      </View>
      {note ? (
        <Text accessibilityLiveRegion={error ? 'polite' : 'none'} style={[headingFace, { color: error ? danger : muted, fontSize: fs(12), lineHeight: fs(12) * 1.45, marginTop: s(5) }]}>{note}</Text>
      ) : null}
    </View>
  );
}

type KitButtonProps = {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  /** Grey, as in the kit, until the form is filled in. It still answers a tap, by saying what is missing. */
  dim?: boolean;
  outline?: boolean;
  /** 'google' or a MaterialCommunityIcons name. */
  icon?: 'google' | 'fingerprint' | 'face-recognition';
};

/** The kit's full-width bar: black, or outlined. */
export function KitButton({ label, onPress, accessibilityLabel, busy, disabled, dim, outline, icon }: KitButtonProps) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { button, onButton, ink, muted } = colors.editorial;
  const color = outline ? ink : onButton;
  const off = Boolean(disabled || busy);
  return (
    <Touchable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={[
        styles.button,
        { minHeight: Math.max(48, s(50)), gap: s(12), paddingHorizontal: s(16), opacity: disabled && !busy ? 0.5 : 1 },
        outline ? { borderWidth: 1, borderColor: muted } : { backgroundColor: dim ? muted : button },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : icon === 'google' ? (
        <Image source={require('@/assets/images/google-g.png')} style={styles.google} accessible={false} />
      ) : icon ? (
        <MaterialCommunityIcons name={icon} size={20} color={color} />
      ) : null}
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3} style={[headingFace, { color, fontSize: fs(14), letterSpacing: fs(14) * 0.12, flexShrink: 1 }]}>{label.toUpperCase()}</Text>
    </Touchable>
  );
}

export function KitCheckbox({ checked, onChange, children, label, error }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  /** What a screen reader says. */
  label: string;
  error?: string;
}) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, body, page, muted } = colors.editorial;
  const danger = colors.status.danger.text;
  return (
    <View>
      <Touchable
        accessibilityRole="checkbox"
        accessibilityLabel={error ? `${label}. ${error}` : label}
        accessibilityState={{ checked }}
        // react-native-web reads the ARIA prop, not accessibilityState.
        aria-checked={checked}
        haptic="selection"
        scaleTo={1}
        onPress={() => onChange(!checked)}
        style={[styles.row, styles.check, { gap: s(10) }]}
      >
        <View style={[styles.box, { borderColor: error ? danger : checked ? ink : muted, backgroundColor: checked ? ink : 'transparent' }]}>
          {checked ? <Ionicons name="checkmark" size={13} color={page} /> : null}
        </View>
        <Text style={[headingFace, styles.flex, { color: body, fontSize: fs(13), lineHeight: fs(13) * 1.5 }]}>{children}</Text>
      </Touchable>
      {error ? <Text accessibilityLiveRegion="polite" style={[headingFace, { color: danger, fontSize: fs(12) }]}>{error}</Text> : null}
    </View>
  );
}

/** Accent text that acts as a link, on its own or inside a sentence. */
export function KitLink({ children, onPress }: { children: string; onPress: () => void }) {
  const { colors } = useAppTheme();
  return <Text accessibilityRole="link" onPress={onPress} style={[headingFace, { color: colors.editorial.price }]}>{children}</Text>;
}

/**
 * The privacy notice must be shown before an account is created, Google included, and children need
 * a parent's consent, so eco is 18+ (India's DPDP Act).
 */
export function KitPrivacyNote({ lead, from }: { lead: string; from: '/login' | '/signup' }) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { fs } = useEditorialLayout();
  const notice: Href = { pathname: '/privacy', params: { from } };
  return (
    <Text style={[headingFace, styles.centerText, { color: colors.editorial.label, fontSize: fs(12), lineHeight: fs(12) * 1.6 }]}>
      {lead} <KitLink onPress={() => router.push(notice)}>Privacy Notice</KitLink>.
    </Text>
  );
}

export function KitOr() {
  const { colors } = useAppTheme();
  const { fs } = useEditorialLayout();
  return <Text style={[headingFace, styles.centerText, { color: colors.editorial.body, fontSize: fs(14), letterSpacing: 1 }]}>OR</Text>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  centerText: { textAlign: 'center' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabLine: { position: 'absolute', left: 0, right: 0, bottom: 3 },
  tabDiamond: { position: 'absolute', bottom: 0.75 },
  field: { alignSelf: 'stretch', minWidth: 0 },
  input: { flex: 1, minWidth: 0, paddingVertical: 0, paddingHorizontal: 0 },
  eye: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  google: { width: 18, height: 18 },
  check: { alignItems: 'flex-start', paddingVertical: 8 },
  box: { width: 18, height: 18, borderWidth: 1, marginTop: 1, alignItems: 'center', justifyContent: 'center' },
});
