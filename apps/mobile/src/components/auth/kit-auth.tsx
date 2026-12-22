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
  const { body, muted, accent } = colors.editorial;
  return (
    <View accessibilityRole="tablist" style={[styles.row, { height: s(43), marginLeft: active === 'login' ? s(3) : 0, marginRight: active === 'login' ? 0 : s(3) }]}>
      {([['login', 'SIGN IN'], ['signup', 'REGISTER']] as const).map(([key, label]) => {
        const selected = key === active;
        // The kit gives the open tab 163 of the width and sets each label a little off its line's middle.
        const nudge = key === 'login' ? (selected ? -4 : -8) : selected ? 2.5 : 6.5;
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
            hitSlop={{ top: 8 }}
            style={[styles.tab, { flex: selected ? 163 : 177 }]}
          >
            <Text maxFontSizeMultiplier={1.3} style={[headingFace, { color: body, opacity: selected ? 1 : 0.5, fontSize: fs(14), lineHeight: fs(34), letterSpacing: s(3), transform: [{ translateX: s(nudge) }] }]}>{label}</Text>
            <View style={[styles.tabLine, { top: s(38.5), opacity: selected ? 1 : 0.2, backgroundColor: selected ? accent : muted }]} />
            {selected ? <Diamond size={6} color={accent} style={[styles.tabDiamond, { top: s(39) - 3, transform: [{ translateX: -s(2.5) }, { rotate: '45deg' }] }]} /> : null}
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
    <View style={{ alignItems: 'center', gap: s(1) }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={[headingFace, styles.centerText, { color: colors.editorial.ink, fontSize: fs(14), lineHeight: fs(20), letterSpacing: s(2) }]}>{title.toUpperCase()}</Text>
      <Text style={[headingFace, styles.centerText, { color: colors.editorial.label, fontSize: fs(16), lineHeight: fs(24), minHeight: s(68), maxWidth: s(292) }]}>{children}</Text>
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
  /** How far under the field's middle a typed value sits; the kit sets names lower than the rest. */
  valueDrop?: number;
  ref?: Ref<TextInput>;
};

/** The kit's field: its name as the placeholder, over one line. */
export function KitField({ label, error, password, hint, valueDrop = 8, ref, style, onFocus, onBlur, ...props }: KitFieldProps) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { body, muted, placeholder, fieldLine } = colors.editorial;
  const danger = colors.status.danger.text;
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const note = error ?? hint;
  // Once something is typed, the placeholder's name moves above it in small type, as in the kit's filled form.
  const named = Boolean(props.value);
  return (
    <View style={styles.field}>
      <View style={[styles.row, { alignItems: 'center', borderBottomWidth: 1, borderBottomColor: error ? danger : focused ? muted : fieldLine }]}>
        {named ? <Text accessible={false} maxFontSizeMultiplier={1} style={[headingFace, styles.name, { color: placeholder, top: s(5), fontSize: fs(12), lineHeight: fs(18) }]}>{label}</Text> : null}
        <TextInput
          placeholder={label}
          placeholderTextColor={placeholder}
          maxFontSizeMultiplier={1.5}
          {...props}
          ref={ref}
          accessibilityLabel={error ? `${label}. ${error}` : label}
          secureTextEntry={password ? !visible : props.secureTextEntry}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }}
          style={[headingFace, styles.input, { color: body, fontSize: named ? Math.max(16, fs(16)) : Math.max(15, fs(15)), minHeight: Math.max(47, s(49)), paddingTop: named ? s(valueDrop * 2) : 0 }, style]}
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
  const { colors, isDark } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { button, onButton, ink, rule } = colors.editorial;
  const color = outline ? ink : isDark ? onButton : '#F8F0E7';
  const off = Boolean(disabled || busy);
  return (
    <Touchable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={[
        styles.button,
        { minHeight: Math.max(48, s(48)), gap: s(icon === 'google' ? 16 : 10), paddingHorizontal: s(16), opacity: (disabled || dim) && !busy ? 0.5 : 1 },
        outline ? { borderWidth: 1, borderColor: rule } : { backgroundColor: button },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : icon === 'google' ? (
        <Image source={require('@/assets/images/google-g.png')} style={{ width: s(24), height: s(24) }} accessible={false} />
      ) : icon ? (
        <MaterialCommunityIcons name={icon} size={20} color={color} />
      ) : null}
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3} style={[headingFace, { color, fontSize: fs(16), lineHeight: fs(24), flexShrink: 1 }]}>{label.toUpperCase()}</Text>
    </Touchable>
  );
}

export function KitCheckbox({ checked, onChange, children, label, error, large = false }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  /** What a screen reader says. */
  label: string;
  error?: string;
  /** The kit's 14/24 sentence, for the terms on Register. */
  large?: boolean;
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
        <View style={[styles.box, { marginTop: large ? 3 : 1, borderColor: error ? danger : checked ? ink : muted, backgroundColor: checked ? ink : 'transparent' }]}>
          {checked ? <Ionicons name="checkmark" size={13} color={page} /> : null}
        </View>
        <Text style={[headingFace, styles.flex, large ? { color: ink, fontSize: fs(14), lineHeight: fs(24) } : { color: body, fontSize: fs(13), lineHeight: fs(13) * 1.5 }]}>{children}</Text>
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
  const { s, fs } = useEditorialLayout();
  return <Text style={[headingFace, styles.centerText, { color: colors.editorial.ink, fontSize: fs(14), lineHeight: fs(20), letterSpacing: s(2) }]}>OR</Text>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  centerText: { textAlign: 'center' },
  tab: { alignItems: 'center' },
  tabLine: { position: 'absolute', left: 0, right: 0, height: 1 },
  tabDiamond: { position: 'absolute' },
  field: { alignSelf: 'stretch', minWidth: 0 },
  input: { flex: 1, minWidth: 0, paddingBottom: 0, paddingHorizontal: 0 },
  name: { position: 'absolute', left: 0 },
  eye: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  check: { alignItems: 'flex-start', paddingVertical: 8 },
  box: { width: 18, height: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
