import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme, type HapticKind } from '@/theme';

import type { IoniconName } from './button';
import { PressableScale } from './pressable';
import { Text } from './text';

export type IconButtonVariant = 'plain' | 'tonal' | 'outline' | 'glass' | 'primary';

const SIZES = { sm: { box: 32, icon: 18 }, md: { box: 40, icon: 20 }, lg: { box: 48, icon: 22 } } as const;

export type IconButtonProps = {
  icon: IoniconName;
  /** Required: icon-only controls must say what they do. */
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: IconButtonVariant;
  size?: keyof typeof SIZES;
  /** `true` for a dot, a number for a count (99+ caps). */
  badge?: boolean | number;
  color?: string;
  haptic?: HapticKind;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Round icon control with a 44pt minimum touch target and an optional badge. */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'plain',
  size = 'md',
  badge,
  color,
  haptic,
  disabled,
  style,
}: IconButtonProps) {
  const { colors, borderWidth, hitSlop, motion, opacity } = useAppTheme();
  const metrics = SIZES[size];
  const surface = {
    plain: { backgroundColor: 'transparent' },
    tonal: { backgroundColor: colors.surface.muted },
    outline: { backgroundColor: 'transparent', borderWidth: borderWidth.thin, borderColor: colors.border.default },
    glass: { backgroundColor: colors.overlay.glass },
    primary: { backgroundColor: colors.action.primary },
  }[variant];
  const iconColor = color ?? (variant === 'primary' ? colors.action.onPrimary : colors.icon.primary);
  const showCount = typeof badge === 'number' && badge > 0;

  return (
    <PressableScale
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      haptic={haptic}
      hitSlop={metrics.box < 44 ? hitSlop : undefined}
      onPress={onPress}
      scaleTo={motion.pressScale.icon}
      style={[
        styles.button,
        { width: metrics.box, height: metrics.box, borderRadius: metrics.box / 2, opacity: disabled ? opacity.disabled : 1 },
        surface,
        style,
      ]}>
      <Ionicons name={icon} size={metrics.icon} color={iconColor} />
      {badge === true || showCount ? (
        <View
          style={[
            showCount ? styles.countBadge : styles.dotBadge,
            { backgroundColor: colors.commerce.badgeSale, borderColor: colors.background.default },
          ]}>
          {showCount ? (
            <Text variant="micro" style={[styles.countText, { color: colors.commerce.onBadgeSale }]} maxFontSizeMultiplier={1}>
              {badge > 99 ? '99+' : badge}
            </Text>
          ) : null}
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotBadge: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  countBadge: {
    position: 'absolute',
    top: 1,
    right: 0,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontSize: 11,
    lineHeight: 14,
  },
});
