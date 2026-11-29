import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, View, type TextInputProps } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';

import { Text, TextInput } from '@/components/ui/text';
import { haptics, shape, spacing, useAppTheme } from '@/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type AuthInputProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Leading icon; tints to the focus colour while the field is active. */
  icon: IoniconName;
  /** Secure entry with an animated show/hide toggle. */
  password?: boolean;
  /** Shows a confirming check (e.g. a well-formed email). */
  valid?: boolean;
  /** Error state: red outline and icon. */
  invalid?: boolean;
  /** Increment to shake the field (failed submit). */
  shakeKey?: number;
  /** Rendered at the end of the label row (e.g. "Forgot password?"). */
  labelAccessory?: ReactNode;
  ref?: Ref<TextInput>;
};

const FIELD_HEIGHT = 54;
const FOCUS = { duration: 180, easing: Easing.bezier(0.2, 0, 0, 1), reduceMotion: ReduceMotion.System };

/**
 * Text field with the auth micro-interactions: a focus ring that eases in, an icon that
 * picks up the focus colour, a check once the value is valid, and a shake on error.
 * All animation runs on the UI thread and honours Reduce Motion.
 */
export function AuthInput({
  label,
  icon,
  password,
  valid,
  invalid,
  shakeKey = 0,
  labelAccessory,
  ref,
  onFocus,
  onBlur,
  ...props
}: AuthInputProps) {
  const { colors } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const focus = useSharedValue(0);
  const error = useSharedValue(0);
  const shakeX = useSharedValue(0);
  const eyeTurn = useSharedValue(0);

  useEffect(() => {
    error.value = withTiming(invalid ? 1 : 0, FOCUS);
  }, [invalid, error]);

  useEffect(() => {
    if (shakeKey === 0) return;
    shakeX.value = withSequence(
      withTiming(-9, { duration: 45, reduceMotion: ReduceMotion.System }),
      withTiming(8, { duration: 70, reduceMotion: ReduceMotion.System }),
      withTiming(-6, { duration: 65, reduceMotion: ReduceMotion.System }),
      withTiming(4, { duration: 60, reduceMotion: ReduceMotion.System }),
      withSpring(0, { damping: 14, stiffness: 400, reduceMotion: ReduceMotion.System }),
    );
  }, [shakeKey, shakeX]);

  const idleBorder = colors.border.default;
  const focusBorder = colors.border.focus;
  const errorBorder = colors.status.danger.text;

  const shellStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(error.value, [0, 1], [interpolateColor(focus.value, [0, 1], [idleBorder, focusBorder]), errorBorder]),
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: Math.max(focus.value, error.value) * 0.9,
    transform: [{ scale: 0.985 + 0.015 * Math.max(focus.value, error.value) }],
  }));
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shakeX.value }] }));
  const eyeStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${eyeTurn.value * 180}deg` }] }));

  const iconColor = invalid ? colors.status.danger.text : focused ? colors.icon.primary : colors.icon.tertiary;
  const ringColor = invalid ? colors.status.danger.surface : colors.accent.subtle;

  return (
    <Animated.View style={shakeStyle}>
      <View style={styles.labelRow}>
        <Text variant="label" tone={invalid ? 'danger' : 'primary'}>{label}</Text>
        {labelAccessory}
      </View>

      <View>
        <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: ringColor }, ringStyle]} />
        <Animated.View style={[styles.shell, { backgroundColor: colors.surface.default }, shellStyle]}>
          <Ionicons name={icon} size={19} color={iconColor} />
          <TextInput
            {...props}
            ref={ref}
            accessibilityLabel={props.accessibilityLabel ?? label}
            accessibilityState={{ ...(props.accessibilityState ?? {}) }}
            accessibilityHint={invalid ? 'This field needs attention' : props.accessibilityHint}
            placeholderTextColor={colors.text.tertiary}
            selectionColor={colors.text.primary}
            cursorColor={colors.text.primary}
            secureTextEntry={password ? !revealed : props.secureTextEntry}
            style={[styles.input, { color: colors.text.primary }]}
            onFocus={(event) => {
              setFocused(true);
              focus.value = withTiming(1, FOCUS);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              focus.value = withTiming(0, FOCUS);
              onBlur?.(event);
            }}
          />

          {valid && !password && !invalid ? (
            <Animated.View
              entering={ZoomIn.springify().damping(12).stiffness(260).reduceMotion(ReduceMotion.System)}
              exiting={ZoomOut.duration(140).reduceMotion(ReduceMotion.System)}
              accessible
              accessibilityLabel={`${label} looks good`}>
              <Ionicons name="checkmark-circle" size={20} color={colors.status.success.text} />
            </Animated.View>
          ) : null}

          {password ? (
            <Pressable
              onPress={() => {
                haptics.selection();
                setRevealed((current) => !current);
                eyeTurn.value = withSpring(revealed ? 0 : 1, { damping: 16, stiffness: 220, reduceMotion: ReduceMotion.System });
              }}
              hitSlop={10}
              style={styles.eye}
              accessibilityRole="button"
              accessibilityLabel={revealed ? 'Hide password' : 'Show password'}>
              <Animated.View style={eyeStyle}>
                <Ionicons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.icon.secondary} />
              </Animated.View>
            </Pressable>
          ) : null}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    minHeight: 20,
  },
  ring: {
    position: 'absolute',
    top: -4,
    left: -4,
    right: -4,
    bottom: -4,
    borderRadius: shape.input + 4,
    borderWidth: 4,
  },
  shell: {
    height: FIELD_HEIGHT,
    borderRadius: shape.input,
    borderWidth: 1.25,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 16,
    paddingVertical: 0,
  },
  eye: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
});
