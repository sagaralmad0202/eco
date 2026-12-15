import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  TextInputProps,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { Text, TextInput } from '@/components/ui/text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { PressableScale } from '@/components/ui/pressable';
import { Touchable } from '@/components/ui/touchable';
import { font, haptics, radius, shape, typography, useAppTheme } from '@/theme';

/** Auth surfaces read the same semantic roles as the rest of the app. */
function usePalette() {
  const { colors, isDark, elevation } = useAppTheme();
  return {
    colors,
    elevation,
    isLight: !isDark,
    action: colors.action.primary,
    onAction: colors.action.onPrimary,
    field: colors.surface.muted,
    line: colors.border.default,
    placeholder: colors.text.tertiary,
  };
}

type AuthScreenProps = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  fitContent?: boolean;
  contentVerticalOffset?: number;
  variant?: 'sign-in';
};

export function AuthScreen({
  title,
  subtitle,
  children,
  footer,
  fitContent = false,
  contentVerticalOffset = 0,
  variant,
}: AuthScreenProps) {
  const router = useRouter();
  const { colors } = usePalette();
  const isSignIn = variant === 'sign-in';
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSubscription = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSubscription = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <SafeAreaView
      edges={fitContent || isSignIn ? ['top', 'bottom'] : ['top']}
      style={[styles.safeArea, { backgroundColor: colors.background.canvas }]}
    >
      <View style={styles.topBar}>
        <Touchable
          onPress={goBack}
          activeOpacity={0.7}
          style={[styles.backButton, isSignIn && styles.signInBackButton]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={isSignIn ? 20 : 22} color={colors.icon.primary} />
        </Touchable>
        <View style={styles.brand} pointerEvents="none">
          <Text maxFontSizeMultiplier={1} style={[styles.brandText, isSignIn && styles.signInBrandText, { color: colors.text.primary }]}>eco</Text>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            fitContent && styles.fitScrollContent,
            { paddingBottom: fitContent ? 8 : 24 },
            isSignIn && styles.signInScrollContent,
          ]}
          scrollEnabled={!fitContent || keyboardVisible}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.content,
              contentVerticalOffset !== 0 && {
                transform: [{ translateY: contentVerticalOffset }],
              },
            ]}
          >
            <View style={[styles.headingBlock, isSignIn && styles.signInHeading]}>
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={1.2}
                style={[styles.title, isSignIn && styles.signInTitle, { color: colors.text.primary }]}
              >
                {title}
              </Text>
              <Text style={[styles.subtitle, isSignIn && styles.signInSubtitle, { color: colors.text.secondary }]}>{subtitle}</Text>
            </View>
            {children}
            {footer}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type AuthFieldProps = TextInputProps & {
  label: string;
  right?: React.ReactNode;
  helper?: string;
  password?: boolean;
  outlined?: boolean;
  dense?: boolean;
  /** Overrides the field height (48 dense, 54 outlined), e.g. on the smallest phones. Keep it ≥ 44. */
  fieldHeight?: number;
  ref?: React.Ref<TextInput>;
};

export function AuthField({ label, right, helper, password, outlined, dense, fieldHeight, ref, style, onFocus, onBlur, ...props }: AuthFieldProps) {
  const { colors, field, line, placeholder } = usePalette();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.field}>
      <View style={[styles.labelRow, dense && styles.denseLabelRow]}>
        <Text style={[styles.label, dense && styles.denseLabel, { color: colors.text.primary }]}>{label}</Text>
        {right}
      </View>

      <View
        style={[
          styles.inputShell,
          outlined && styles.outlinedInputShell,
          dense && styles.denseInputShell,
          fieldHeight != null && { height: fieldHeight },
          {
            backgroundColor: outlined ? colors.surface.default : field,
            borderColor: focused ? colors.border.focus : colors.border.control,
            borderWidth: focused ? 1.5 : 1,
          },
        ]}
      >
        <TextInput
          // Input text follows the phone's text size up to 1.3× so it always fits the 48 pt field.
          maxFontSizeMultiplier={1.3}
          {...props}
          ref={ref}
          accessibilityLabel={props.accessibilityLabel ?? label}
          style={[styles.input, outlined && styles.outlinedInput, dense && styles.denseInput, { color: colors.text.primary }, style]}
          placeholderTextColor={placeholder}
          secureTextEntry={password ? !visible : props.secureTextEntry}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
        />
        {password && (
          <Touchable
            onPress={() => {
              haptics.selection();
              setVisible((current) => !current);
            }}
            activeOpacity={0.7}
            hitSlop={outlined ? undefined : 8}
            style={[styles.eyeButton, outlined && styles.outlinedEyeButton, dense && styles.denseEyeButton]}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          >
            <Ionicons
              name={visible ? 'eye-off-outline' : 'eye-outline'}
              size={dense ? 17 : 18}
              color={colors.icon.secondary}
            />
          </Touchable>
        )}
      </View>

      {helper ? (
        <Text style={[styles.helper, dense && styles.denseHelper, { color: colors.text.secondary }]}>{helper}</Text>
      ) : null}
    </View>
  );
}

type AuthButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
};

/** Primary auth action — the design-system Button, so every CTA in the app matches. */
export function AuthButton({ label, onPress, loading, disabled }: AuthButtonProps) {
  return <Button title={label} onPress={onPress} loading={loading} disabled={disabled} fullWidth />;
}

export function AuthCheckbox({
  checked,
  onChange,
  label,
  accessibilityLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Plain text, or text with an inline link (pass accessibilityLabel then). */
  label: React.ReactNode;
  accessibilityLabel?: string;
}) {
  const { colors, line, action, onAction } = usePalette();

  return (
    <PressableScale
      onPress={() => onChange(!checked)}
      haptic="selection"
      scaleTo={0.99}
      style={styles.checkRow}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? (typeof label === 'string' ? label : undefined)}
      accessibilityState={{ checked }}
      // react-native-web reads the ARIA prop, not accessibilityState.
      aria-checked={checked}
    >
      <View
        style={[
          styles.checkbox,
          {
            backgroundColor: checked ? action : 'transparent',
            borderColor: checked ? action : colors.border.control,
          },
        ]}
      >
        {checked && <Ionicons name="checkmark" size={13} color={onAction} />}
      </View>
      <Text style={[styles.checkLabel, { color: colors.text.primary }]}>{label}</Text>
    </PressableScale>
  );
}

/** The privacy notice must be shown before a social sign-in creates an account (DPDP Act). */
export function OAuthPrivacyNote({
  style,
  lead = 'By continuing with Google, you confirm you are 18 or older and agree to the',
}: {
  style?: StyleProp<TextStyle>;
  /** The sentence before "Privacy Notice". Sign up covers both of its sign-up buttons with one note. */
  lead?: string;
}) {
  const { colors } = usePalette();
  const router = useRouter();
  const pathname = usePathname();

  return (
    <Text style={[styles.oauthNote, { color: colors.text.secondary }, style]}>
      {lead}{' '}
      <Text
        accessibilityRole="link"
        onPress={() => router.push({ pathname: '/privacy', params: { from: pathname } })}
        style={[styles.inlineLink, { color: colors.text.primary }]}
      >
        Privacy Notice
      </Text>
      .
    </Text>
  );
}

export function AuthDivider({ label = 'OR CONTINUE WITH' }: { label?: string }) {
  const { colors } = usePalette();
  return <Text style={[styles.divider, { color: colors.text.secondary }]}>{label}</Text>;
}

export function GoogleButton({ onPress, loading, disabled, style }: {
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, line } = usePalette();

  return (
    <PressableScale
      onPress={onPress}
      disabled={loading || disabled}
      pressedOpacity={0.9}
      accessibilityLabel="Continue with Google"
      accessibilityState={{ disabled: !!(loading || disabled), busy: !!loading }}
      style={[
        styles.googleButton,
        {
          backgroundColor: colors.surface.default,
          borderColor: line,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.text.primary} style={styles.googleIcon} />
      ) : (
        <Image
          source={require('@/assets/images/google-g.png')}
          style={styles.googleIcon}
          resizeMode="contain"
          accessible={false}
        />
      )}
      <Text style={[styles.googleLabel, { color: colors.text.primary }]}>Continue with Google</Text>
    </PressableScale>
  );
}

export function AuthError({ message, style }: { message: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = usePalette();

  return (
    <View
      style={[
        styles.errorBox,
        {
          backgroundColor: colors.status.danger.surface,
          borderColor: colors.status.danger.border,
        },
        style,
      ]}
      accessibilityRole="alert"
    >
      <Ionicons name="alert-circle" size={17} color={colors.status.danger.text} style={styles.errorIcon} />
      <Text style={[styles.errorText, { color: colors.status.danger.text }]}>{message}</Text>
    </View>
  );
}

export function AuthFooter({
  prompt,
  action,
  onPress,
}: {
  prompt: string;
  action: string;
  onPress: () => void;
}) {
  const { colors } = usePalette();

  return (
    <View style={styles.footer}>
      <Text style={[styles.footerPrompt, { color: colors.text.secondary }]}>{prompt} </Text>
      <Touchable onPress={onPress} activeOpacity={0.7} hitSlop={8} accessibilityRole="button">
        <Text style={[styles.footerAction, { color: colors.text.primary }]}>{action}</Text>
      </Touchable>
    </View>
  );
}

export function AuthModalShell({
  visible,
  onClose,
  children,
  fieldFocused = false,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /**
   * True while a field in the dialog has focus. On Android the dialog then moves to the top of the
   * screen: dialogs draw edge-to-edge, so the window doesn't resize for the keyboard and a centred
   * dialog would end up under it.
   */
  fieldFocused?: boolean;
}) {
  const { colors, elevation, line } = usePalette();
  const insets = useSafeAreaInsets();
  const liftAboveKeyboard = Platform.OS === 'android' && fieldFocused;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={[styles.flex, { backgroundColor: colors.overlay.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
        <View
          pointerEvents="box-none"
          style={[
            styles.modalBackdrop,
            liftAboveKeyboard && { justifyContent: 'flex-start', paddingTop: insets.top + 24 },
          ]}
        >
          <View
            accessibilityViewIsModal
            style={[
              styles.modalCard,
              elevation.xl,
              {
                backgroundColor: colors.surface.raised,
                borderColor: line,
              },
            ]}
          >
            <Touchable
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={8}
              style={[styles.modalClose, { backgroundColor: colors.surface.muted }]}
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
            >
              <Ionicons name="close" size={20} color={colors.icon.primary} />
            </Touchable>
            {children}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1 },

  topBar: {
    height: 50,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  backButton: {
    position: 'absolute',
    left: 10,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  /** The "eco" wordmark. */
  brandText: {
    ...font('bold'),
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.5,
  },
  signInBackButton: { left: 18 },
  signInBrandText: { fontSize: 22, lineHeight: 28, letterSpacing: -0.8 },

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  fitScrollContent: {
    paddingTop: 4,
  },
  signInScrollContent: {
    justifyContent: 'flex-start',
    paddingTop: 42,
    paddingBottom: 32,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  headingBlock: {
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    ...typography.display,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.body,
    marginTop: 8,
    textAlign: 'center',
  },
  signInHeading: { alignItems: 'flex-start', marginBottom: 26 },
  signInTitle: { ...typography.displayLarge, textAlign: 'left' },
  signInSubtitle: { ...typography.bodyLarge, textAlign: 'left' },

  field: { gap: 0 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  label: {
    ...typography.bodySmall,
    ...font('semibold'),
  },
  inputShell: {
    height: 48,
    borderRadius: shape.input,
    paddingLeft: 16,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: typography.bodyLarge.fontSize,
    paddingVertical: 0,
    textAlignVertical: 'center',
  },
  eyeButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  outlinedInputShell: { height: 54, paddingRight: 4 },
  outlinedInput: { fontSize: typography.bodyLarge.fontSize },
  outlinedEyeButton: { width: 44, height: 44, marginRight: 0 },
  denseLabelRow: { marginBottom: 4 },
  denseLabel: { ...typography.labelSmall, ...font('semibold') },
  denseInputShell: { height: 48, paddingRight: 2 },
  denseInput: { fontSize: typography.bodyLarge.fontSize },
  denseEyeButton: { width: 40, height: 40, marginRight: 0 },
  helper: {
    ...typography.caption,
    marginTop: 5,
  },
  denseHelper: {
    marginTop: 3,
  },

  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    gap: 10,
    paddingVertical: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    marginTop: 0,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkLabel: {
    ...typography.bodySmall,
    ...font('medium'),
    flex: 1,
  },
  inlineLink: {
    ...font('semibold'),
    textDecorationLine: 'underline',
  },
  oauthNote: {
    ...typography.caption,
    textAlign: 'center',
  },

  divider: {
    marginTop: 18,
    marginBottom: 12,
    ...typography.overline,
    textAlign: 'center',
  },

  googleButton: {
    height: 52,
    borderRadius: shape.button,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIcon: { width: 18, height: 18, marginRight: 10 },
  googleLabel: {
    ...typography.label,
    ...font('semibold'),
  },

  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 16,
  },
  errorIcon: { marginTop: 1 },
  errorText: {
    flex: 1,
    ...typography.bodySmall,
    ...font('medium'),
  },

  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  footerPrompt: {
    ...typography.bodySmall,
  },
  footerAction: {
    ...typography.bodySmall,
    ...font('semibold'),
  },

  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: shape.dialog,
    borderWidth: 1,
    padding: 24,
    paddingTop: 26,
  },
  modalClose: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
});
