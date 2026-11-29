import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, type ComponentProps } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import Animated, { Keyframe, ReduceMotion } from 'react-native-reanimated';

import { duration, easing, useAppTheme, type AppTheme, type TypographyVariant } from '@/theme';

import { PressableScale, type PressableScaleProps } from './pressable';
import { Text } from './text';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** A new label ("Added to bag", "Signed in") settles in from slightly smaller. */
const LABEL_ENTERING = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: easing.enter },
})
  .duration(duration.fast)
  .reduceMotion(ReduceMotion.System);
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'accent';
export type ButtonSize = 'sm' | 'md' | 'lg';

const SIZES: Record<ButtonSize, { height: number; paddingX: number; text: TypographyVariant; icon: number; gap: number }> = {
  sm: { height: 34, paddingX: 14, text: 'labelSmall', icon: 14, gap: 6 },
  md: { height: 44, paddingX: 18, text: 'label', icon: 16, gap: 8 },
  lg: { height: 52, paddingX: 24, text: 'labelLarge', icon: 18, gap: 8 },
};

function variantColors({ colors: c }: AppTheme, variant: ButtonVariant, disabled: boolean) {
  if (disabled) {
    const filled = variant !== 'ghost' && variant !== 'outline';
    return {
      background: filled ? c.action.primaryDisabled : 'transparent',
      foreground: filled ? c.action.onPrimaryDisabled : c.text.disabled,
      border: variant === 'outline' ? c.border.default : 'transparent',
    };
  }
  switch (variant) {
    case 'primary':
      return { background: c.action.primary, foreground: c.action.onPrimary, border: 'transparent' };
    case 'secondary':
      return { background: c.action.secondary, foreground: c.action.onSecondary, border: 'transparent' };
    case 'outline':
      return { background: 'transparent', foreground: c.text.primary, border: c.text.primary };
    case 'ghost':
      return { background: 'transparent', foreground: c.text.primary, border: 'transparent' };
    case 'danger':
      return { background: c.status.danger.solid, foreground: c.status.danger.onSolid, border: 'transparent' };
    case 'accent':
      return { background: c.accent.solid, foreground: c.accent.onSolid, border: 'transparent' };
  }
}

export type ButtonProps = Omit<PressableScaleProps, 'children'> & {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IoniconName;
  iconPosition?: 'leading' | 'trailing';
  /** Shows a spinner in place of the label (width is kept, so nothing jumps). */
  loading?: boolean;
  fullWidth?: boolean;
};

/**
 * eco button — capsule, Poppins SemiBold, tactile press.
 *
 *   <Button title="Add to bag" icon="bag-handle-outline" onPress={add} loading={adding} fullWidth />
 *   <Button title="Size guide" variant="outline" size="sm" />
 */
export function Button({
  title,
  variant = 'primary',
  size = 'lg',
  icon,
  iconPosition = 'leading',
  loading = false,
  fullWidth = false,
  disabled,
  style,
  accessibilityLabel,
  ...props
}: ButtonProps) {
  const theme = useAppTheme();
  const isDisabled = !!disabled || loading;
  const metrics = SIZES[size];
  const { background, foreground, border } = variantColors(theme, variant, !!disabled);
  const iconNode = icon ? <Ionicons name={icon} size={metrics.icon} color={foreground} /> : null;
  // Only a label that *changes* animates; the first render stays still.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);

  return (
    <PressableScale
      {...props}
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      pressedOpacity={0.9}
      style={[
        styles.base,
        {
          minHeight: metrics.height,
          paddingHorizontal: metrics.paddingX,
          borderRadius: theme.shape.button,
          backgroundColor: background,
          borderColor: border,
          borderWidth: variant === 'outline' ? theme.borderWidth.thin : 0,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}>
      <Animated.View
        key={`${title}-${icon ?? ''}`}
        entering={mounted.current ? LABEL_ENTERING : undefined}
        style={[styles.content, { gap: metrics.gap }, loading && styles.hidden]}>
        {iconPosition === 'leading' && iconNode}
        <Text variant={metrics.text} weight="semibold" numberOfLines={1} style={{ color: foreground }}>
          {title}
        </Text>
        {iconPosition === 'trailing' && iconNode}
      </Animated.View>
      {loading && <ActivityIndicator style={StyleSheet.absoluteFill} color={foreground} size="small" />}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: {
    opacity: 0,
  },
});
